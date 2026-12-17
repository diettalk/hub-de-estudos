export type ParsedDisciplina = {
  grupo?: string; // Ex: "P1 — CONHECIMENTOS GERAIS"
  emoji: string;
  title: string;
  topicos: string[];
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
 * Normaliza textos colados da IA (mesmo quando vêm em linha única ou com escapes \# e 1\.)
 */
function normalizeMarkdown(raw: string): string {
  let text = raw.replace(/\r\n/g, '\n').trim();

  // Remove escapes comuns de Markdown vindos de editores/chatbots (ex: \# ou 1\.)
  text = text.replace(/\\([#*_\-.()[\]])/g, '$1');

  // Se o texto veio todo em uma ou poucas linhas (sem quebras entre seções/itens),
  // injeta quebras de linha antes dos marcadores estruturais.
  text = text
    // Quebra antes de separadores ---
    .replace(/\s+---\s+/g, '\n---\n')
    // Quebra antes de cabeçalhos #, ##, ###
    .replace(/\s+(#{1,3}\s+)/g, '\n$1')
    // Quebra antes de itens com "- 📄" ou "- " seguido de número/texto de tópico ou metadado
    .replace(/\s+(-\s+📄\s*)/g, '\n$1')
    .replace(
      /\s+(-\s+(?:\*\*)?(?:Banca|Cargo|Estrutura da Prova|Data da Prova|Status|Prioridades\/Observações|Prioridades|Observações)(?:\*\*)?:)/gi,
      '\n$1'
    );

  return text;
}

/**
 * Extrai emoji inicial de um título (ex: "📘 Língua Portuguesa" -> { emoji: "📘", title: "Língua Portuguesa" })
 */
function splitLeadingEmoji(text: string, fallbackEmoji = '📘'): { emoji: string; title: string } {
  const cleaned = text.trim();
  const emojiMatch = cleaned.match(
    /^(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*)\s+(.*)$/u
  );
  if (emojiMatch) {
    return {
      emoji: emojiMatch[1],
      title: emojiMatch[2].trim(),
    };
  }
  return {
    emoji: fallbackEmoji,
    title: cleaned,
  };
}

/**
 * Converte data em formato DD/MM/AAAA ou AAAA-MM-DD para AAAA-MM-DD (aceito pelo Postgres)
 */
function parseDateToISO(value: string): string | null {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const br = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  return null;
}

export function parsePlanoMarkdown(rawInput: string): ParsedPlano {
  const normalized = normalizeMarkdown(rawInput);
  const lines = normalized
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && l !== '---');

  let nome = 'Novo Plano de Estudos';
  let banca: string | null = null;
  let data_prova: string | null = null;
  let status: 'ativo' | 'previsto' | 'arquivado' = 'ativo';
  const prioridades: string[] = [];

  const disciplinas: ParsedDisciplina[] = [];
  let currentGrupo: string | undefined = undefined;
  let currentDisciplina: ParsedDisciplina | null = null;

  for (const line of lines) {
    // 1. Título do Plano (# PLANO DE ESTUDOS: ...)
    if (/^#\s+/.test(line) && !/^##/.test(line)) {
      const rawTitle = line.replace(/^#\s+/, '').trim();
      nome = rawTitle.replace(/^PLANO DE ESTUDOS:\s*/i, '').trim() || nome;
      continue;
    }

    // 2. Grupo / Bloco (## P1 — CONHECIMENTOS GERAIS)
    if (/^##\s+/.test(line) && !/^###/.test(line)) {
      const rawGroup = line.replace(/^##\s+/, '').trim();
      // Ignora título genérico da exportação se houver
      if (!/^DISCIPLINAS SELECIONADAS/i.test(rawGroup)) {
        currentGrupo = rawGroup;
      }
      continue;
    }

    // 3. Disciplina (### 📘 Língua Portuguesa)
    if (/^###\s+/.test(line)) {
      const rawDisc = line.replace(/^###\s+/, '').trim();
      const { emoji, title } = splitLeadingEmoji(rawDisc, '📘');
      currentDisciplina = {
        grupo: currentGrupo,
        emoji,
        title,
        topicos: [],
      };
      disciplinas.push(currentDisciplina);
      continue;
    }

    // 4. Metadados do plano (antes de entrar em disciplinas)
    if (!currentDisciplina && /^[-*]\s+/.test(line)) {
      const cleanMeta = line.replace(/^[-*]\s+/, '').replace(/\*\*/g, '').trim();

      if (/^Banca:/i.test(cleanMeta)) {
        banca = cleanMeta.replace(/^Banca:\s*/i, '').trim() || null;
        continue;
      }
      if (/^Data da Prova:/i.test(cleanMeta)) {
        data_prova = parseDateToISO(cleanMeta.replace(/^Data da Prova:\s*/i, ''));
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
      if (/^(Prioridades\/Observações|Prioridades|Observações):/i.test(cleanMeta)) {
        const val = cleanMeta
          .replace(/^(Prioridades\/Observações|Prioridades|Observações):\s*/i, '')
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
    }

    // 5. Tópicos dentro da disciplina atual (- 📄 ... ou - ...)
    if (currentDisciplina && /^[-*•]\s+/.test(line)) {
      const rawTopico = line
        .replace(/^[-*•]\s+/, '')
        .replace(/^📄\s*/, '')
        .trim();

      if (
        rawTopico &&
        !/^\(Nenhum subtópico cadastrado/i.test(rawTopico)
      ) {
        currentDisciplina.topicos.push(rawTopico);
      }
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
