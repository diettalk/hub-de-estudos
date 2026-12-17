'use client';

import React, { useState, useMemo, useTransition } from 'react';
import { useRouter } from 'next/navigation';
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
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Upload,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Archive,
  RefreshCw,
  FolderPlus,
  BookOpen,
} from 'lucide-react';
import { type Concurso } from '@/lib/types';
import { parsePlanoMarkdown } from '@/lib/planoMarkdownParser';
import { importarPlanoEstruturado } from '@/app/actions';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

interface ImportarPlanoModalProps {
  isOpen: boolean;
  onClose: () => void;
  todosPlanos: Concurso[];
  /** Plano atual selecionado (se abriu de dentro de um plano) */
  initialPlanoId?: number | null;
  /** Callback opcional para abrir o plano recém-criado/atualizado */
  onImported?: (concursoId: number) => void;
}

export function ImportarPlanoModal({
  isOpen,
  onClose,
  todosPlanos,
  initialPlanoId = null,
  onImported,
}: ImportarPlanoModalProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [rawText, setRawText] = useState('');
  const [modo, setModo] = useState<'novo' | 'substituir'>('novo');
  const [planoRelacionadoId, setPlanoRelacionadoId] = useState<string>(
    initialPlanoId ? String(initialPlanoId) : todosPlanos[0] ? String(todosPlanos[0].id) : 'nenhum'
  );
  const [arquivarAntigo, setArquivarAntigo] = useState(true);
  const [incluirPrefixoBloco, setIncluirPrefixoBloco] = useState(false);

  // Interpreta o Markdown em tempo real
  const parsed = useMemo(() => {
    if (!rawText.trim()) return null;
    return parsePlanoMarkdown(rawText);
  }, [rawText]);

  const totalTopicos = useMemo(() => {
    if (!parsed) return 0;
    return parsed.disciplinas.reduce((acc, d) => acc + d.topicos.length, 0);
  }, [parsed]);

  const canSubmit =
    Boolean(parsed && parsed.disciplinas.length > 0) &&
    (modo === 'novo' || (modo === 'substituir' && planoRelacionadoId !== 'nenhum'));

  const handleImportar = () => {
    if (!parsed || !canSubmit) return;

    const idSelecionado =
      planoRelacionadoId !== 'nenhum' ? Number(planoRelacionadoId) : null;

    startTransition(async () => {
      const res = await importarPlanoEstruturado({
        modo,
        targetConcursoId: modo === 'substituir' ? idSelecionado : null,
        arquivarConcursoId: modo === 'novo' && arquivarAntigo ? idSelecionado : null,
        incluirPrefixoBloco,
        plano: parsed,
      });

      if (res?.error) {
        toast.error(res.error);
        return;
      }

      toast.success(
        `Pronto! ${res.disciplinasCriadas} disciplinas e ${res.topicosCriados} tópicos importados com sucesso!`
      );
      setRawText('');
      onClose();
      router.refresh();
      if (res.concursoId && onImported) {
        onImported(res.concursoId);
      }
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isPending && onClose()}>
      <DialogContent className="w-[95vw] max-w-5xl max-h-[92vh] flex flex-col gap-4 p-4 sm:p-6 overflow-hidden rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
            <span className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
              <Upload className="w-4 h-4" />
            </span>
            <span>Importar Plano e Disciplinas da IA</span>
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            Cole o texto estruturado retornado pela IA para criar ou substituir todas as disciplinas e tópicos do seu plano de uma só vez.
          </DialogDescription>
        </DialogHeader>

        {/* CORPO PRINCIPAL */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 overflow-y-auto pr-1 flex-1 min-h-0">
          {/* ESQUERDA: ÁREA DE COLAGEM + CONFIGURAÇÃO */}
          <div className="lg:col-span-6 flex flex-col gap-3">
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                1. Cole aqui o Markdown gerado pela IA
              </label>
              <Textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={`# PLANO DE ESTUDOS: MEU CONCURSO\n- Banca: Cebraspe\n\n### 📘 Língua Portuguesa\n- 📄 1 Interpretação de textos\n- 📄 2 Crase`}
                className="min-h-[200px] lg:min-h-[250px] font-mono text-[11px] leading-relaxed bg-secondary/20 border-border rounded-xl resize-none"
              />
            </div>

            {/* MODO DE APLICAÇÃO */}
            <div className="space-y-2.5 p-3.5 rounded-xl border border-border bg-secondary/10">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block">
                2. Como aplicar no Hub?
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setModo('novo')}
                  className={cn(
                    'p-3 rounded-xl border text-left transition-all space-y-1',
                    modo === 'novo'
                      ? 'border-emerald-500/60 bg-emerald-500/10 text-foreground'
                      : 'border-border bg-card/50 text-muted-foreground hover:text-foreground'
                  )}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <FolderPlus className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Criar Novo Plano</span>
                  </div>
                  <p className="text-[10px] text-muted-foreground leading-snug">
                    Cria um plano novo e opcionalmente arquiva o antigo (mais seguro).
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setModo('substituir')}
                  disabled={todosPlanos.length === 0}
                  className={cn(
                    'p-3 rounded-xl border text-left transition-all space-y-1 disabled:opacity-50',
                    modo === 'substituir'
                      ? 'border-amber-500/60 bg-amber-500/10 text-foreground'
                      : 'border-border bg-card/50 text-muted-foreground hover:text-foreground'
                  )}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
                    <span>Substituir Plano Atual</span>
                  </div>
                  <p className="text-[10px] text-muted-foreground leading-snug">
                    Troca a grade do plano escolhido (sem apagar suas notas antigas).
                  </p>
                </button>
              </div>

              {/* SELETOR DO PLANO ANTIGO / ALVO */}
              {todosPlanos.length > 0 && (
                <div className="space-y-2 pt-1">
                  {modo === 'novo' && (
                    <label className="flex items-center gap-2 text-xs cursor-pointer">
                      <Checkbox
                        checked={arquivarAntigo}
                        onCheckedChange={(v) => setArquivarAntigo(Boolean(v))}
                      />
                      <span className="flex items-center gap-1">
                        <Archive className="w-3.5 h-3.5 text-muted-foreground" />
                        Arquivar plano antigo automaticamente
                      </span>
                    </label>
                  )}

                  {(modo === 'substituir' || (modo === 'novo' && arquivarAntigo)) && (
                    <Select
                      value={planoRelacionadoId}
                      onValueChange={setPlanoRelacionadoId}
                    >
                      <SelectTrigger className="h-9 text-xs rounded-xl bg-background">
                        <SelectValue placeholder="Selecione o plano..." />
                      </SelectTrigger>
                      <SelectContent>
                        {todosPlanos.map((p) => (
                          <SelectItem key={p.id} value={String(p.id)} className="text-xs">
                            🎯 {p.nome} ({p.status})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
              )}

              <label className="flex items-center gap-2 text-xs cursor-pointer pt-1">
                <Checkbox
                  checked={incluirPrefixoBloco}
                  onCheckedChange={(v) => setIncluirPrefixoBloco(Boolean(v))}
                />
                <span className="text-muted-foreground">
                  Prefixar bloco no nome da disciplina (ex: <code className="text-foreground">[P1] Língua Portuguesa</code>)
                </span>
              </label>
            </div>
          </div>

          {/* DIREITA: PRÉVIA ESTRUTURADA EM TEMPO REAL */}
          <div className="lg:col-span-6 flex flex-col gap-2 min-h-[240px]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                3. Prévia Detectada
              </span>
              {parsed && parsed.disciplinas.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 text-[10px]">
                    {parsed.disciplinas.length} disciplinas
                  </Badge>
                  <Badge variant="secondary" className="text-[10px]">
                    {totalTopicos} tópicos
                  </Badge>
                </div>
              )}
            </div>

            <div className="flex-1 rounded-xl border border-border bg-secondary/20 p-3.5 overflow-y-auto max-h-[380px] space-y-3">
              {!parsed ? (
                <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center text-muted-foreground gap-2 px-4">
                  <BookOpen className="w-7 h-7 opacity-40" />
                  <p className="text-xs font-medium">
                    Cole o texto da IA à esquerda para visualizar a estrutura antes de salvar.
                  </p>
                </div>
              ) : parsed.disciplinas.length === 0 ? (
                <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center text-amber-400 gap-2 px-4">
                  <AlertCircle className="w-6 h-6" />
                  <p className="text-xs font-semibold">
                    Nenhuma disciplina encontrada ainda.
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Certifique-se de que as disciplinas comecem com <code>### </code> e os tópicos com <code>- </code>.
                  </p>
                </div>
              ) : (
                <>
                  {/* Cabeçalho do Plano detectado */}
                  <div className="p-3 rounded-xl bg-card border border-border/80 space-y-1">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="text-sm font-extrabold text-foreground truncate">
                        {parsed.nome}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground pl-6">
                      {parsed.banca && <span>Banca: <strong className="text-foreground">{parsed.banca}</strong></span>}
                      {parsed.data_prova && <span>• Prova: {parsed.data_prova}</span>}
                      <span>• Status: {parsed.status}</span>
                    </div>
                    {parsed.prioridades.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1 pl-6">
                        {parsed.prioridades.map((p, i) => (
                          <Badge key={i} variant="secondary" className="text-[10px] font-normal">
                            {p}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Lista de Disciplinas e Tópicos */}
                  <div className="space-y-2">
                    {parsed.disciplinas.map((disc, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-card/70 border border-border/60 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-foreground truncate">
                            {disc.emoji}{' '}
                            {incluirPrefixoBloco && disc.grupo
                              ? `[${disc.grupo.split('—')[0].trim()}] `
                              : ''}
                            {disc.title}
                          </span>
                          <Badge variant="outline" className="text-[10px] shrink-0 font-mono">
                            {disc.topicos.length} tóp.
                          </Badge>
                        </div>
                        {disc.topicos.length > 0 && (
                          <ul className="pl-4 space-y-0.5 text-[11px] text-muted-foreground list-disc">
                            {disc.topicos.slice(0, 4).map((t, ti) => (
                              <li key={ti} className="truncate">
                                {t}
                              </li>
                            ))}
                            {disc.topicos.length > 4 && (
                              <li className="text-[10px] text-emerald-400 list-none -ml-4 pt-0.5">
                                + {disc.topicos.length - 4} tópico(s)...
                              </li>
                            )}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* RODAPÉ */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-border">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            disabled={isPending}
            className="text-xs rounded-xl"
          >
            Cancelar
          </Button>

          <Button
            type="button"
            size="sm"
            disabled={!canSubmit || isPending}
            onClick={handleImportar}
            className="h-9 px-5 text-xs font-bold bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl gap-2"
          >
            {isPending ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Importando disciplinas e tópicos...</span>
              </>
            ) : (
              <>
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {modo === 'substituir'
                    ? 'Substituir Plano com Nova Grade'
                    : arquivarAntigo && todosPlanos.length > 0
                    ? 'Criar Novo Plano e Arquivar Antigo'
                    : 'Criar Novo Plano no Hub'}
                </span>
              </>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
