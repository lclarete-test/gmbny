(() => {
  const key = "gmbny-language";
  const url = new URL(location.href);
  let saved;
  try { saved = localStorage.getItem(key); } catch {}
  const language = (url.searchParams.get("lang") || saved) === "en" ? "en" : "pt";
  document.documentElement.lang = language === "en" ? "en-US" : "pt-BR";
  const dictionary = Object.assign({}, window.gmbTranslations || {}, {
  "Frentes e posições em aberto": "Open Workstreams & Positions",
  "Publicações": "Publications",
  "Definir a estratégia de publicação científica": "Define the scientific publication strategy",
  "Coordenar o desenvolvimento de artigos científicos": "Coordinate scientific manuscript development",
  "Coordenação": "Coordination",
  "Dados": "Data",
  "Metodologias e Avaliação": "Methodology & Evaluation",
  "Identificar e integrar fontes de dados": "Identify and integrate data sources",
  "Monitorar a qualidade e a completude dos registros": "Monitor data quality and completeness",
  "Preparar bases e relatórios descritivos": "Prepare datasets and descriptive reports",
  "Avaliar adesão, participação e resultados": "Evaluate adherence, engagement and outcomes",
  "Elaborar relatórios de avaliação": "Prepare evaluation reports",
  "Expansão da equipe": "Team Expansion",
  "Equipe": "Team",
  "Comitê de Inovação Social e Digital · Grupo Mulheres do Brasil Nova York": "Social and Digital Innovation Committee · Grupo Mulheres do Brasil New York",
  "Coordenação Geral": "Committee Leadership",
  "Planejamento estratégico": "Strategic planning",
  "Definição de prioridades, metas e cronograma": "Define priorities, goals and timelines",
  "Coordenação das frentes de trabalho": "Coordinate workstreams",
  "Supervisão da implementação e dos resultados": "Oversee implementation and outcomes",
  "Frentes de trabalho": "Workstreams",
  "Dados e Avaliação": "Data & Evaluation",
  "Atualizar o painel de monitoramento": "Maintain the monitoring dashboard",
  "Definir indicadores de desempenho": "Define performance indicators",
  "Organizar e validar os dados coletados": "Organize and validate collected data",
  "Monitorar adesão e participação": "Monitor adherence and engagement",
  "Medir o impacto do programa": "Evaluate program impact",
  "Elaborar relatórios de resultados": "Prepare outcomes reports",
  "Metodologias": "Methodology",
  "Criar protocolos operacionais": "Develop operational protocols",
  "Desenvolver fichas de avaliação dos participantes": "Develop participant assessment tools",
  "Padronizar instrumentos e processos de coleta": "Standardize data collection tools and processes",
  "Estruturar o acompanhamento dos participantes": "Design participant monitoring processes",
  "Propor melhorias metodológicas": "Identify methodological improvements",
  "Planejamento em Saúde": "Health Planning",
  "Orientar a estratégia de saúde pública": "Advise on public health strategy",
  "Identificar necessidades da população imigrante": "Identify immigrant health needs",
  "Apoiar a elaboração de conteúdos técnicos para os participantes": "Support the development of technical content for participants",
  "Orientar a adequação cultural das intervenções": "Advise on culturally appropriate interventions",
  "Apoiar o planejamento de novas iniciativas": "Support the planning of new initiatives",
  "Operações e Desenvolvimento Institucional": "Operations & Institutional Development",
  "Posição em aberto": "Open position",
  "Responsabilidade temporária: Lívia Clarete": "Interim lead: Lívia Clarete",
  "Grants e financiamento": "Grants & funding",
  "Parcerias institucionais": "Institutional partnerships",
  "Operações e implementação da primeira turma do DPP": "Operations and implementation of the first DPP cohort",
  "IT e infraestrutura tecnológica": "IT & technology infrastructure",
  "Futuras contratações": "Planned Hires",
  "A contratar": "To be hired",
  "Captação de recursos": "Grant Development",
  "Mapear oportunidades de financiamento": "Identify funding opportunities",
  "Elaborar e submeter propostas": "Develop and submit grant proposals",
  "Gerenciar prazos e requisitos": "Manage deadlines and requirements",
  "Acompanhamento dos participantes": "Participant Coaching",
  "Conduzir as sessões do DPP": "Deliver DPP sessions",
  "Acompanhar os participantes": "Support participants",
  "Registrar participação e progresso": "Track attendance and progress",
  "Pesquisa e Publicações Acadêmicas": "Research & Academic Publications",
  "Desenvolver artigos científicos": "Develop scientific manuscripts",
  "Preparar abstracts para congressos": "Prepare conference abstracts",
  "Coordenar submissões acadêmicas": "Coordinate academic submissions",
  "Disseminar resultados de pesquisa": "Disseminate research findings"
});
  const links = document.querySelector(".hub-nav .hub-links");
  if (links && !links.querySelector('a[href="team.html"]')) {
    const team = document.createElement("a");
    team.href = "team.html";
    team.textContent = "Equipe";
    if (url.pathname.endsWith("/team.html")) team.setAttribute("aria-current", "page");
    links.append(team);
  }
  const translate = value => dictionary[value.trim()] || value;
  if (language === "en") {
    document.title = document.title.split(" | ").map(translate).join(" | ");
    const localize = root => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode: node => node.parentElement?.closest("script, style, svg, noscript") ?
          NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
      });
      const localizeText = node => {
        const value = node.data.trim();
        const translated = translate(value);
        if (translated !== value) node.data = node.data.replace(value, translated);
      };
      if (root.nodeType === Node.TEXT_NODE) {
        if (!root.parentElement?.closest("script, style, svg, noscript")) localizeText(root);
      } else {
        while (walker.nextNode()) localizeText(walker.currentNode);
      }
    };
    localize(document.body);
    document.querySelectorAll("[aria-label], [title], [placeholder], meta[name=description]").forEach(element => {
      for (const attribute of ["aria-label", "title", "placeholder", "content"]) {
        if (element.hasAttribute(attribute)) element.setAttribute(attribute, translate(element.getAttribute(attribute)));
      }
    });
    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === "characterData") localize(record.target);
        else for (const node of record.addedNodes) localize(node);
      }
    });
    observer.observe(document.querySelector("main") || document.body, {
      childList: true, subtree: true, characterData: true
    });
  }
  const nav = document.querySelector(".hub-nav .wrap");
  if (!nav) return;
  const switcher = document.createElement("div");
  switcher.className = "language-switcher";
  switcher.setAttribute("role", "group");
  switcher.setAttribute("aria-label", language === "en" ? "Language" : "Idioma");
  for (const [code, flag, label] of [["pt", "🇧🇷", "Português"], ["en", "🇺🇸", "English"]]) {
    const link = document.createElement("a");
    const target = new URL(url);
    target.searchParams.set("lang", code);
    link.href = target.href;
    link.lang = code === "en" ? "en-US" : "pt-BR";
    link.hreflang = link.lang;
    if (language === code) link.setAttribute("aria-current", "true");
    link.innerHTML = `<span aria-hidden="true">${flag}</span> ${label}`;
    link.addEventListener("click", () => {
      try { localStorage.setItem(key, code); } catch {}
    });
    switcher.append(link);
  }
  nav.append(switcher);
  document.querySelectorAll("a[href]").forEach(link => {
    const target = new URL(link.href, url);
    if (target.origin !== url.origin || !target.pathname.startsWith(url.pathname.replace(/[^/]*$/, "")) ||
        !target.pathname.endsWith(".html") || target.searchParams.has("lang")) return;
    target.searchParams.set("lang", language);
    link.href = target.href;
  });
})();
