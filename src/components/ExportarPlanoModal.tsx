'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Copy,
  Check,
  Download,
  Sparkles,
  CheckSquare,
  Square,
  FileText,
} from 'lucide-react';
import { type Concurso, type Disciplina } from '@/lib/types';
import { extractLinksAndPriorities } from './ConcursoFormModal';
import { toast } from 'sonner';

interface ExportarPlanoModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Todos os planos disponíveis para permitir alternar dentro do modal */
  todosPlanos: Concurso[];
  /** Plano inicial pré-selecionado (opcional) */
  initialPlanoId?: number | null;
  /** Disciplina inicial pré-selecionada (se abrir de dentro de uma disciplina) */
  initialDisciplinaId?: number | null;
  /** Lista completa de páginas do usuário (para montar todos os níveis de subtópicos) */
  paginasDisponiveis: Disciplina[];
}

/**
 * Monta recursivamente os filhos de uma página a partir da lista plana `paginasDisponiveis`
 */
function getChildrenRecursive(
  parentId: number,
  allPages: Disciplina[],
  visited = new Set<number>()
): Disciplina[] {
  if (visited.has(parentId)) return [];
  visited.add(parentId);

  return allPages
    .filter((p) => p.parent_id === parentId)
    .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'))
    .map((child) => ({
      ...child,
      children: getChildrenRecursive(child.id, allPages, new Set(visited)),
    }));
}

/**
 * Conta o total de subtópicos em todos os níveis abaixo de uma disciplina
 */
function countSubtopicos(nodes: Disciplina[]): number {
  return nodes.reduce(
    (acc, node) => acc + 1 + countSubtopicos(node.children || []),
    0
  );
}

/**
 * Extrai texto simples de um conteúdo JSON do Tiptap (caso o usuário marque a opção)
 */
function extractPlainTextFromTiptap(content: unknown): string {
  if (!content || typeof content !== 'object') return '';
  const node = content as { text?: string; content?: unknown[] };
  let text = node.text || '';
  if (Array.isArray(node.content)) {
    const inner = node.content.map(extractPlainTextFromTiptap).join(' ');
    text += (text && inner ? ' ' : '') + inner;
  }
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Formata a árvore de tópicos de uma disciplina em Markdown limpo para IA
 */
function formatTreeMarkdown(
  node: Disciplina,
  depth = 0,
  incluirSubtopicos = true,
  incluirResumo = false
): string {
  const indent = '  '.repeat(depth);
  const prefix = depth === 0 ? '###' : '-';
  const emoji = node.emoji ? `${node.emoji} ` : '';

  let out =
    depth === 0
      ? `\n${prefix} ${emoji}${node.title}\n`
      : `${indent}${prefix} ${emoji}${node.title}\n`;

  if (incluirResumo && node.content) {
    const plain = extractPlainTextFromTiptap(node.content);
    if (plain) {
      const trecho = plain.length > 220 ? `${plain.slice(0, 220)}...` : plain;
      out += `${indent}  > Resumo: ${trecho}\n`;
    }
  }

  if (incluirSubtopicos && node.children && node.children.length > 0) {
    for (const child of node.children) {
      out += formatTreeMarkdown(child, depth + 1, incluirSubtopicos, incluirResumo);
    }
  }

  return out;
}

export function ExportarPlanoModal({
  isOpen,
  onClose,
  todosPlanos,
  initialPlanoId = null,
  initialDisciplinaId = null,
  paginasDisponiveis,
}: ExportarPlanoModalProps) {
  const [planoIdStr, setPlanoIdStr] = useState<string>('');
  const [selectedDiscIds, setSelectedDiscIds] = useState<number[]>([]);
  const [incluirPromptIA, setIncluirPromptIA] = useState(true);
  const [incluirSubtopicos, setIncluirSubtopicos] = useState(true);
  const [incluirResumo, setIncluirResumo] = useState(false);
  const [copied, setCopied] = useState(false);

  // Define plano inicial ao abrir o modal
  useEffect(() => {
    if (!isOpen) return;
    setCopied(false);

    if (initialPlanoId) {
      setPlanoIdStr(String(initialPlanoId));
    } else if (todosPlanos.length > 0) {
      setPlanoIdStr(String(todosPlanos[0].id));
    } else {
      setPlanoIdStr('sem-plano');
    }
  }, [isOpen, initialPlanoId, todosPlanos]);

  const planoAtual = useMemo(
    () => todosPlanos.find((p) => String(p.id) === planoIdStr) || null,
    [todosPlanos, planoIdStr]
  );

  // Monta as disciplinas do plano atual com seus subtópicos recursivos
  const disciplinasDoPlano = useMemo(() => {
    let base: Disciplina[] = [];

    if (planoAtual) {
      base = (planoAtual.concurso_paginas || [])
        .map((cp) => cp.paginas)
        .filter((p): p is Disciplina => Boolean(p));
    } else {
      // Fallback caso não exista plano: usa todas as pastas raiz (parent_id === null)
      base = paginasDisponiveis.filter((p) => p.parent_id === null);
    }

    return base
      .map((disc) => ({
        ...disc,
        children: getChildrenRecursive(disc.id, paginasDisponiveis),
      }))
      .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
  }, [planoAtual, paginasDisponiveis]);

  // Sempre que o plano mudar (ou abrir o modal), seleciona a disciplina específica ou todas
  useEffect(() => {
    if (!isOpen) return;

    if (
      initialDisciplinaId &&
      disciplinasDoPlano.some((d) => d.id === initialDisciplinaId)
    ) {
      setSelectedDiscIds([initialDisciplinaId]);
    } else {
      setSelectedDiscIds(disciplinasDoPlano.map((d) => d.id));
    }
  }, [isOpen, planoIdStr, disciplinasDoPlano, initialDisciplinaId]);

  const allSelected =
    disciplinasDoPlano.length > 0 &&
    selectedDiscIds.length === disciplinasDoPlano.length;

  const handleToggleAll = () => {
    if (allSelected) {
      setSelectedDiscIds([]);
    } else {
      setSelectedDiscIds(disciplinasDoPlano.map((d) => d.id));
    }
  };

  const handleToggleDisciplina = (id: number) => {
    setSelectedDiscIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Gera o texto final em tempo real
  const textoGerado = useMemo(() => {
    const escolhidas = disciplinasDoPlano.filter((d) =>
      selectedDiscIds.includes(d.id)
    );

    if (escolhidas.length === 0) {
      return 'Selecione ao menos uma disciplina ao lado para gerar o texto de exportação.';
    }

    let output = '';

    if (incluirPromptIA) {
      output += `Atue como um especialista em concursos públicos e auditoria de editais.\n`;
      output += `Abaixo está o meu plano de estudos atual com as disciplinas e tópicos que já cadastrei no meu Hub de Estudos.\n`;
      output += `Vou te enviar (ou colar abaixo) o conteúdo programático do edital oficial. Por favor, compare ponto a ponto e me diga:\n`;
      output += `1. Quais disciplinas ou tópicos do edital estão FALTANDO no meu cadastro.\n`;
      output += `2. Quais tópicos que cadastrei NÃO são cobrados no edital (para eu remover ou arquivar).\n`;
      output += `3. Sugestão de divisão ou renomeação de tópicos muito amplos.\n\n`;
      output += `============================================================\n\n`;
    }

    if (planoAtual) {
      const { cleanPriorities } = extractLinksAndPriorities(planoAtual);
      output += `# PLANO DE ESTUDOS: ${planoAtual.nome}\n`;
      if (planoAtual.banca) output += `- Banca: ${planoAtual.banca}\n`;
      if (planoAtual.data_prova) {
        const dataFmt = new Date(planoAtual.data_prova).toLocaleDateString(
          'pt-BR',
          { timeZone: 'UTC' }
        );
        output += `- Data da Prova: ${dataFmt}\n`;
      }
      output += `- Status: ${planoAtual.status}\n`;
      if (cleanPriorities.length > 0) {
        output += `- Prioridades/Observações: ${cleanPriorities.join(' | ')}\n`;
      }
      output += `\n`;
    } else {
      output += `# DISCIPLINAS DO HUB DE ESTUDOS\n\n`;
    }

    const totalTopicosExportados = escolhidas.reduce(
      (acc, d) => acc + countSubtopicos(d.children || []),
      0
    );

    output += `## DISCIPLINAS SELECIONADAS (${escolhidas.length} disciplina(s), ${totalTopicosExportados} tópico(s))\n`;

    for (const disc of escolhidas) {
      output += formatTreeMarkdown(disc, 0, incluirSubtopicos, incluirResumo);
      if (incluirSubtopicos && (!disc.children || disc.children.length === 0)) {
        output += `  - (Nenhum subtópico cadastrado ainda nesta disciplina)\n`;
      }
    }

    return output.trim();
  }, [
    planoAtual,
    disciplinasDoPlano,
    selectedDiscIds,
    incluirPromptIA,
    incluirSubtopicos,
    incluirResumo,
  ]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(textoGerado);
      setCopied(true);
      toast.success('Texto copiado! Agora é só colar na IA junto com o edital.');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error('Não foi possível copiar automaticamente. Copie pela caixa de texto.');
    }
  };

  const handleDownload = () => {
    const slug = (planoAtual?.nome || 'disciplinas-hub')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    const blob = new Blob([textoGerado], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}-auditoria-edital.txt`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Arquivo .txt baixado!');
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-[95vw] max-w-4xl max-h-[90vh] flex flex-col gap-4 p-4 sm:p-6 overflow-hidden rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
            <span className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </span>
            <span>Exportar Plano e Disciplinas para IA</span>
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            Escolha o plano e marque quais disciplinas deseja exportar em texto estruturado para auditar com o edital.
          </DialogDescription>
        </DialogHeader>

        {/* CONTEÚDO PRINCIPAL RESPONSIVO (1 COLUNA NO MOBILE, 2 NO TABLET/DESKTOP) */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 overflow-y-auto pr-1 flex-1 min-h-0">
          {/* COLUNA ESQUERDA: SELETOR DE PLANO + CHECKBOXES */}
          <div className="md:col-span-5 flex flex-col gap-3">
            {/* Escolher Plano */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Plano de Estudos
              </label>
              <Select value={planoIdStr} onValueChange={setPlanoIdStr}>
                <SelectTrigger className="h-9 text-xs rounded-xl bg-secondary/30">
                  <SelectValue placeholder="Selecione um plano..." />
                </SelectTrigger>
                <SelectContent>
                  {todosPlanos.map((p) => (
                    <SelectItem key={p.id} value={String(p.id)} className="text-xs">
                      🎯 {p.nome}
                    </SelectItem>
                  ))}
                  <SelectItem value="sem-plano" className="text-xs">
                    📚 Todas as disciplinas soltas (sem filtro de plano)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Lista de Disciplinas com Checkbox */}
            <div className="flex flex-col gap-1.5 flex-1 min-h-0">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Disciplinas ({selectedDiscIds.length}/{disciplinasDoPlano.length})
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleToggleAll}
                  className="h-7 px-2 text-[11px] gap-1 text-emerald-400 hover:text-emerald-300"
                >
                  {allSelected ? (
                    <>
                      <Square className="w-3.5 h-3.5" /> Desmarcar todas
                    </>
                  ) : (
                    <>
                      <CheckSquare className="w-3.5 h-3.5" /> Selecionar todas
                    </>
                  )}
                </Button>
              </div>

              <div className="border border-border rounded-xl p-2 space-y-1 max-h-52 md:max-h-60 overflow-y-auto bg-secondary/20">
                {disciplinasDoPlano.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-6 px-2">
                    Nenhuma disciplina vinculada a este plano.
                  </p>
                ) : (
                  disciplinasDoPlano.map((disc) => {
                    const checked = selectedDiscIds.includes(disc.id);
                    const totalSub = countSubtopicos(disc.children || []);

                    return (
                      <label
                        key={disc.id}
                        className="flex items-center justify-between gap-2 p-2 rounded-lg hover:bg-secondary/60 cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Checkbox
                            checked={checked}
                            onCheckedChange={() => handleToggleDisciplina(disc.id)}
                          />
                          <span className="text-xs font-medium truncate">
                            {disc.emoji ? `${disc.emoji} ` : '📘 '}
                            {disc.title}
                          </span>
                        </div>
                        <Badge
                          variant="secondary"
                          className="text-[10px] shrink-0 font-mono"
                        >
                          {totalSub} {totalSub === 1 ? 'tóp.' : 'tóps.'}
                        </Badge>
                      </label>
                    );
                  })
                )}
              </div>
            </div>

            {/* Opções extras */}
            <div className="border border-border rounded-xl p-3 space-y-2.5 bg-secondary/10">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                Opções de Exportação
              </span>

              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <Checkbox
                  checked={incluirPromptIA}
                  onCheckedChange={(v) => setIncluirPromptIA(Boolean(v))}
                />
                <span>Incluir prompt de auditoria de edital</span>
              </label>

              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <Checkbox
                  checked={incluirSubtopicos}
                  onCheckedChange={(v) => setIncluirSubtopicos(Boolean(v))}
                />
                <span>Incluir todos os tópicos e subtópicos</span>
              </label>

              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <Checkbox
                  checked={incluirResumo}
                  onCheckedChange={(v) => setIncluirResumo(Boolean(v))}
                />
                <span className="text-muted-foreground">
                  Incluir prévia do resumo interno (Tiptap)
                </span>
              </label>
            </div>
          </div>

          {/* COLUNA DIREITA: PRÉVIA DO TEXTO */}
          <div className="md:col-span-7 flex flex-col gap-1.5 min-h-[240px]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-emerald-400" />
                Prévia do Texto Gerado
              </span>
              <span className="text-[11px] font-mono text-muted-foreground">
                {textoGerado.length.toLocaleString('pt-BR')} chars
              </span>
            </div>

            <Textarea
              readOnly
              value={textoGerado}
              className="flex-1 min-h-[240px] md:min-h-[340px] font-mono text-[11px] leading-relaxed bg-secondary/20 border-border rounded-xl resize-none"
            />
          </div>
        </div>

        {/* RODAPÉ COM AÇÕES */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-border">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            className="text-xs rounded-xl"
          >
            Fechar
          </Button>

          <div className="flex flex-col sm:flex-row gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownload}
              disabled={selectedDiscIds.length === 0}
              className="h-9 px-4 text-xs font-semibold rounded-xl gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Baixar .txt</span>
            </Button>

            <Button
              type="button"
              size="sm"
              onClick={handleCopy}
              disabled={selectedDiscIds.length === 0}
              className="h-9 px-5 text-xs font-bold bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl gap-1.5"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Copiado!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar Texto para IA</span>
                </>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
