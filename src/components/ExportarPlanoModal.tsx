"use client";

import React, { useState, useMemo, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  FileText,
  Copy,
  Check,
  Download,
  Sparkles,
  CheckSquare,
  Square,
} from "lucide-react";
import { Node, Concurso } from "@/lib/types";

interface ExportarPlanoModalProps {
  /** O concurso/plano selecionado (opcional, caso queira usar também na tela de Disciplinas) */
  concurso?: Concurso;
  /** Lista em árvore (Node[]) das disciplinas/pastas disponíveis ou vinculadas a este concurso */
  disciplinas: Node[];
  /** Texto opcional do botão gatilho */
  triggerLabel?: string;
}

/**
 * Percorre recursivamente a árvore de páginas (Node) e monta a indentação em Markdown.
 */
function formatNodeTreeToText(
  node: Node,
  depth = 0,
  includeDescription = false
): string {
  const indent = "  ".repeat(depth);
  const bullet = depth === 0 ? "###" : "-";
  const emoji = node.emoji ? `${node.emoji} ` : "";
  let line =
    depth === 0
      ? `\n${bullet} ${emoji}${node.title}\n`
      : `${indent}${bullet} ${emoji}${node.title}\n`;

  if (includeDescription && node.description) {
    line += `${indent}  > Nota: ${node.description}\n`;
  }

  if (node.children && node.children.length > 0) {
    for (const child of node.children) {
      line += formatNodeTreeToText(child, depth + 1, includeDescription);
    }
  }

  return line;
}

/** Conta quantos subtópicos existem dentro de uma disciplina */
function countSubitems(node: Node): number {
  if (!node.children || node.children.length === 0) return 0;
  return node.children.reduce(
    (acc, child) => acc + 1 + countSubitems(child),
    0
  );
}

export function ExportarPlanoModal({
  concurso,
  disciplinas,
  triggerLabel = "Exportar para IA",
}: ExportarPlanoModalProps) {
  const [open, setOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [incluirPromptIA, setIncluirPromptIA] = useState(true);
  const [incluirDescricoes, setIncluirDescricoes] = useState(false);
  const [copied, setCopied] = useState(false);

  // Sempre que abrir o modal ou mudar as disciplinas, seleciona todas por padrão
  useEffect(() => {
    if (open) {
      setSelectedIds(disciplinas.map((d) => String(d.id)));
      setCopied(false);
    }
  }, [open, disciplinas]);

  const allSelected =
    disciplinas.length > 0 && selectedIds.length === disciplinas.length;

  const toggleAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(disciplinas.map((d) => String(d.id)));
    }
  };

  const toggleDisciplina = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Gera o texto final dinamicamente conforme o usuário marca/desmarca checkboxes
  const generatedText = useMemo(() => {
    const escolhidas = disciplinas.filter((d) =>
      selectedIds.includes(String(d.id))
    );

    if (escolhidas.length === 0) {
      return "Selecione ao menos uma disciplina para gerar o texto de exportação.";
    }

    let output = "";

    if (incluirPromptIA) {
      output += `Atue como um especialista em concursos públicos e planejamento de estudos.\n`;
      output += `Abaixo está a estrutura atual do meu plano de estudos e as disciplinas/tópicos que já cadastrei no meu Hub.\n`;
      output += `Compare essa estrutura com o edital que vou te enviar a seguir e me diga:\n`;
      output += `1. Quais tópicos do edital estão FALTANDO no meu plano.\n`;
      output += `2. Quais tópicos que cadastrei NÃO estão previstos no edital (excesso).\n`;
      output += `3. Sugestão de organização ou tópicos que devo priorizar pela banca.\n\n`;
      output += `==================================================\n\n`;
    }

    if (concurso) {
      output += `# PLANO DE ESTUDOS: ${concurso.nome}\n`;
      if (concurso.banca) output += `- **Banca:** ${concurso.banca}\n`;
      if (concurso.data_prova)
        output += `- **Data da Prova:** ${concurso.data_prova}\n`;
      if (concurso.status) output += `- **Status:** ${concurso.status}\n`;
      if (concurso.prioridades)
        output += `- **Prioridades/Notas:** ${concurso.prioridades}\n`;
      output += `\n`;
    } else {
      output += `# DISCIPLINAS SELECIONADAS (HUB DE ESTUDOS)\n\n`;
    }

    output += `## DISCIPLINAS E TÓPICOS CADASTRADOS (${escolhidas.length})\n`;

    for (const disc of escolhidas) {
      output += formatNodeTreeToText(disc, 0, incluirDescricoes);
    }

    return output.trim();
  }, [concurso, disciplinas, selectedIds, incluirPromptIA, incluirDescricoes]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(generatedText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleDownloadTxt = () => {
    const nomeArquivo = (concurso?.nome || "plano-de-estudos")
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, "-");
    const blob = new Blob([generatedText], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${nomeArquivo}-edital.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <FileText className="h-4 w-4" />
          <span>{triggerLabel}</span>
        </Button>
      </DialogTrigger>

      <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col gap-4 overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            Exportar Plano e Disciplinas para IA
          </DialogTitle>
          <DialogDescription>
            Escolha quais disciplinas incluir no texto estruturado para comparar
            com o edital em uma IA.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 overflow-y-auto pr-1 flex-1">
          {/* Coluna Esquerda: Seleção de Disciplinas e Opções */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">
                Disciplinas ({selectedIds.length}/{disciplinas.length})
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={toggleAll}
                className="h-7 px-2 text-xs gap-1.5"
              >
                {allSelected ? (
                  <>
                    <Square className="h-3.5 w-3.5" /> Desmarcar todas
                  </>
                ) : (
                  <>
                    <CheckSquare className="h-3.5 w-3.5" /> Selecionar todas
                  </>
                )}
              </Button>
            </div>

            <div className="border rounded-lg p-2 space-y-1.5 max-h-60 overflow-y-auto bg-muted/20">
              {disciplinas.length === 0 ? (
                <p className="text-xs text-muted-foreground p-3 text-center">
                  Nenhuma disciplina vinculada a este plano ainda.
                </p>
              ) : (
                disciplinas.map((disc) => {
                  const id = String(disc.id);
                  const isChecked = selectedIds.includes(id);
                  const totalSub = countSubitems(disc);

                  return (
                    <label
                      key={id}
                      className="flex items-center justify-between gap-2 p-2 rounded-md hover:bg-muted/60 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Checkbox
                          checked={isChecked}
                          onCheckedChange={() => toggleDisciplina(id)}
                        />
                        <span className="text-sm truncate">
                          {disc.emoji ? `${disc.emoji} ` : ""}
                          {disc.title}
                        </span>
                      </div>
                      <Badge variant="secondary" className="text-[10px] shrink-0">
                        {totalSub} {totalSub === 1 ? "tópico" : "tópicos"}
                      </Badge>
                    </label>
                  );
                })
              )}
            </div>

            {/* Opções de Formatação */}
            <div className="border rounded-lg p-3 space-y-2.5 bg-muted/10">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Opções do Texto
              </span>

              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <Checkbox
                  checked={incluirPromptIA}
                  onCheckedChange={(v) => setIncluirPromptIA(Boolean(v))}
                />
                <span>Incluir prompt pronto de auditoria de edital</span>
              </label>

              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <Checkbox
                  checked={incluirDescricoes}
                  onCheckedChange={(v) => setIncluirDescricoes(Boolean(v))}
                />
                <span>Incluir descrições/notas das páginas</span>
              </label>
            </div>
          </div>

          {/* Coluna Direita: Preview do Texto Gerado */}
          <div className="flex flex-col gap-2 min-h-[260px]">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Prévia do Texto</span>
              <span className="text-xs text-muted-foreground">
                {generatedText.length} caracteres
              </span>
            </div>
            <Textarea
              readOnly
              value={generatedText}
              className="flex-1 font-mono text-xs resize-none bg-muted/30 min-h-[240px]"
            />
          </div>
        </div>

        {/* Rodapé com Ações */}
        <div className="flex flex-col sm:flex-row justify-end gap-2 pt-2 border-t">
          <Button
            type="button"
            variant="outline"
            onClick={handleDownloadTxt}
            disabled={selectedIds.length === 0}
            className="gap-2"
          >
            <Download className="h-4 w-4" />
            Baixar .txt
          </Button>
          <Button
            type="button"
            onClick={handleCopy}
            disabled={selectedIds.length === 0}
            className="gap-2"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4" />
                Copiado!
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Copiar Texto para IA
              </>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
