export type ParsedTopicNode = {
  emoji: string;
  title: string;
  children: ParsedTopicNode[];
};

export type ParsedDisciplina = {
  grupo?: string; // Ex: "P1 — CONHECIMENTOS GERAIS"
  emoji: string;
  title: string;
  topicos: ParsedTopicNode[];
};

export type ParsedPlano = {
  nome: string;
  banca: string | null;
  data_prova: string | null;
  status: 'ativo' | 'previsto' | 'arquivado';
  prioridades: string[];
  disciplinas: ParsedDisciplina[];
};

/**
 * Conta recursivamente todos os nós (tópicos + subtópicos) de uma árvore
 */
export function countParsedTopics(nodes: ParsedTopicNode[]): number {
  return nodes.reduce(
    (acc, n) => acc + 1 + countParsedTopics(n.children || []),
    0
  );
}

/**
 * Remove escapes de Markdown (\#, 1\., \*) preservando indentação de cada linha
 */
function normalizeMarkdown(raw: string): string {
  let text = raw.replace(/\r\n/g, '\n').replace(/\t/g, '  ');

  // Remove escapes comuns vindos de chatbots/editores (ex: \# ou 1\.)
  text = text.replace(/\\([#*_\-.()[\]])/g, '$1');

  // Se o texto veio colado quase tudo numa linha única (sem quebras), injeta quebras nos marcadores
  const nonEmptyLines = text.split('\n').filter((l) => l.trim().length > 0);
  if (nonEmptyLines.length <= 3 && text.length > 180) {
    text = text
      .replace(/\s+---\s+/g, '\n---\n')
      .replace(/\s+(#{1,3}\s+)/g, '\n$1')
      .replace(/\s+([-*•]\s+📄\s*)/g, '\n$1')
      .replace(
        /\s+([-*]\s+(?:\*\*)?(?:Banca|Cargo|Estrutura da Prova|Data da Prova|Status|Prioridades\/Observações|Prioridades|Observações)(?:\*\*)?:)/gi,
        '\n$1'
      );
  }

  return text;
}

/**
 * Separa emoji inicial de um texto (ex: "📘 Língua Portuguesa" -> { emoji: "📘", title: "Língua Portuguesa" })
 */
function splitLeadingEmoji(
  text: string,
  fallbackEmoji: string
): { emoji: string; title: string; hadEmoji: boolean } {
  const cleaned = text.trim();
  const match = cleaned.match(
    /^(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*)\s+(.*)$/u
  );
  if (match) {
    return {
      emoji: match[1],
      title: match[2].trim(),
      hadEmoji: true,
    };
  }
  return {
    emoji: fallbackEmoji,
    title: cleaned,
    hadEmoji: false,
  };
}

function parseDateToISO(value: string): string | null {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const br = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  return null;
}

/**
 * Detecta se a linha é um título de disciplina mesmo sem "###" (ex: copiado renderizado sem markdown)
 */
function isImplicitDisciplinaLine(trimmed: string): boolean {
  // Começa com emoji típico de pasta/livro (📘 📗 📕 📙 📓 📚 📂 📁 ✍️ ⚖️ 🏥 🧮 💻) e não é bullet nem 📄
  return /^(?:📘|📗|📕|📙|📓|📚|📂|📁|✍️|⚖️|🏥|🧮|💻|🧠|🧪|🩺)\s+\S+/.test(
    trimmed
  );
}

export function parsePlanoMarkdown(rawInput: string): ParsedPlano {
  const normalized = normalizeMarkdown(rawInput);
  const rawLines = normalized.split('\n');

  let nome = 'Novo Plano de Estudos';
  let banca: string | null = null;
  let data_prova: string | null = null;
  let status: 'ativo' | 'previsto' | 'arquivado' = 'ativo';
  const prioridades: string[] = [];

  const disciplinas: ParsedDisciplina[] = [];
  let currentGrupo: string | undefined = undefined;
  let currentDisciplina: ParsedDisciplina | null = null;

  // Pilha para suportar subtópicos indentados (múltiplos níveis) dentro da disciplina atual
  let topicStack: { indent: number; node: ParsedTopicNode }[] = [];

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed || /^-{3,}$/.test(trimmed) || /^\*{3,}$/.test(trimmed)) {
      continue;
    }

    const indent = rawLine.length - rawLine.trimStart().length;

    // 1. Título do Plano (# PLANO DE ESTUDOS: ...)
    if (/^#\s+/.test(trimmed) && !/^##/.test(trimmed)) {
      const rawTitle = trimmed.replace(/^#\s+/, '').trim();
      nome = rawTitle.replace(/^PLANO DE ESTUDOS:\s*/i, '').trim() || nome;
      continue;
    }

    // 2. Grupo / Bloco (## P1 — CONHECIMENTOS GERAIS)
    if (/^##\s+/.test(trimmed) && !/^###/.test(trimmed)) {
      const rawGroup = trimmed.replace(/^##\s+/, '').trim();
      if (!/^DISCIPLINAS SELECIONADAS/i.test(rawGroup)) {
        currentGrupo = rawGroup;
      }
      continue;
    }

    // 3. Disciplina (### ... OU linha começando com emoji de disciplina sem bullet)
    if (/^###\s+/.test(trimmed) || isImplicitDisciplinaLine(trimmed)) {
      const rawDisc = trimmed.replace(/^###\s+/, '').trim();
      const { emoji, title } = splitLeadingEmoji(rawDisc, '📘');
      currentDisciplina = {
        grupo: currentGrupo,
        emoji,
        title,
        topicos: [],
      };
      disciplinas.push(currentDisciplina);
      topicStack = [];
      continue;
    }

    // 4. Metadados do plano (antes da primeira disciplina)
    if (!currentDisciplina) {
      const cleanMeta = trimmed
        .replace(/^[-*•]\s+/, '')
        .replace(/\*\*/g, '')
        .trim();

      if (/^PLANO DE ESTUDOS:/i.test(cleanMeta)) {
        nome = cleanMeta.replace(/^PLANO DE ESTUDOS:\s*/i, '').trim() || nome;
        continue;
      }
      if (/^Banca:/i.test(cleanMeta)) {
        banca = cleanMeta.replace(/^Banca:\s*/i, '').trim() || null;
        continue;
      }
      if (/^Data da Prova:/i.test(cleanMeta)) {
        data_prova = parseDateToISO(
          cleanMeta.replace(/^Data da Prova:\s*/i, '')
        );
        continue;
      }
      if (/^Status:/i.test(cleanMeta)) {
        const s = cleanMeta.replace(/^Status:\s*/i, '').trim().toLowerCase();
        if (s === 'ativo' || s === 'previsto' || s === 'arquivado') {
          status = s;
        }
        continue;
      }
      if (/^(Cargo|Estrutura da Prova):/i.test(cleanMeta)) {
        prioridades.push(cleanMeta);
        continue;
      }
      if (
        /^(Prioridades\/Observações|Prioridades|Observações):/i.test(cleanMeta)
      ) {
        const val = cleanMeta
          .replace(
            /^(Prioridades\/Observações|Prioridades|Observações):\s*/i,
            ''
          )
          .trim();
        if (val) {
          val
            .split('|')
            .map((p) => p.trim())
            .filter(Boolean)
            .forEach((p) => prioridades.push(p));
        }
        continue;
      }
      // Bloco sem "##" (ex: "P1 — CONHECIMENTOS GERAIS")
      if (/^P\d+\s*[—–-]/i.test(cleanMeta)) {
        currentGrupo = cleanMeta;
        continue;
      }
      continue;
    }

    // 5. Dentro de uma disciplina: checa se mudou de bloco sem "##" (ex: "P2 — ...")
    if (/^P\d+\s*[—–-]/i.test(trimmed)) {
      currentGrupo = trimmed;
      continue;
    }

    // 6. Tópicos e Subtópicos (aceita "- ", "* ", "• ", "📄 ", ou linha indentada)
    const isBullet = /^[-*•]\s+/.test(trimmed);
    const isPageEmoji = /^📄\s+/.test(trimmed);

    if (isBullet || isPageEmoji) {
      const withoutBullet = trimmed.replace(/^[-*•]\s+/, '').trim();
      if (!withoutBullet || /^\(Nenhum subtópico cadastrado/i.test(withoutBullet)) {
        continue;
      }

      const { emoji, title } = splitLeadingEmoji(withoutBullet, '📄');
      if (!title) continue;

      const newNode: ParsedTopicNode = {
        emoji,
        title,
        children: [],
      };

      // Resolve o nível hierárquico baseado na indentação (espaços à esquerda)
      while (
        topicStack.length > 0 &&
        topicStack[topicStack.length - 1].indent >= indent
      ) {
        topicStack.pop();
      }

      if (topicStack.length === 0) {
        currentDisciplina.topicos.push(newNode);
      } else {
        topicStack[topicStack.length - 1].node.children.push(newNode);
      }

      topicStack.push({ indent, node: newNode });
    }
  }

  return {
    nome,
    banca,
    data_prova,
    status,
    prioridades,
    disciplinas,
  };
}
