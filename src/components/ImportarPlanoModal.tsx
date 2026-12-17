'use client';

import React, { useState, useMemo, useTransition, useEffect } from 'react';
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
import { Input } from '@/components/ui/input';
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
  Trash2,
  FolderArchive,
  FolderTree,
} from 'lucide-react';
import { type Concurso } from '@/lib/types';
import {
  parsePlanoMarkdown,
  countParsedTopics,
  type ParsedTopicNode,
} from '@/lib/planoMarkdownParser';
import {
  importarPlanoEstruturado,
  type AcaoDisciplinasAntigas,
} from '@/app/actions';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

interface ImportarPlanoModalProps {
  isOpen: boolean;
  onClose: () => void;
  todosPlanos: Concurso[];
  initialPlanoId?: number | null;
  onImported?: (concursoId: number) => void;
}

function renderTopicPreview(nodes: ParsedTopicNode[], limit = 4) {
  const visible = nodes.slice(0, limit);
  const rest = nodes.length - visible.length;

  return (
    <ul className="pl-4 space-y-0.5 text-[11px] text-muted-foreground">
      {visible.map((t, i) => (
        <li key={i} className="space-y-0.5">
          <div className="truncate">
            <span>{t.emoji} </span>
            <span>{t.title}</span>
          </div>
          {t.children && t.children.length > 0 && (
            <div className="pl-3 border-l border-border/70">
              {renderTopicPreview(t.children, 2)}
            </div>
          )}
        </li>
      ))}
      {rest > 0 && (
        <li className="text-[10px] text-emerald-400 pt-0.5">
          + {rest} tópico(s)...
        </li>
      )}
    </ul>
  );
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
  const [customNomePlano, setCustomNomePlano] = useState('');
  const [modo, setModo] = useState<'novo' | 'substituir'>('novo');
  const [planoRelacionadoId, setPlanoRelacionadoId] = useState<string>(
    initialPlanoId
      ? String(initialPlanoId)
      : todosPlanos[0]
      ? String(todosPlanos[0].id)
      : 'nenhum'
  );
  const [arquivarPlanoAntigo, setArquivarPlanoAntigo] = useState(true);
  const [acaoDisciplinasAntigas, setAcaoDisciplinasAntigas] =
    useState<AcaoDisciplinasAntigas>('arquivar_todas');
  const [agruparPorBloco, setAgruparPorBloco] = useState(true);
  const [incluirPrefixoBloco, setIncluirPrefixoBloco] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setPlanoRelacionadoId(
        initialPlanoId
          ? String(initialPlanoId)
          : todosPlanos[0]
          ? String(todosPlanos[0].id)
          : 'nenhum'
      );
    }
  }, [isOpen, initialPlanoId, todosPlanos]);

  // Interpreta o Markdown em tempo real
  const parsed = useMemo(() => {
    if (!rawText.trim()) return null;
    return parsePlanoMarkdown(rawText);
  }, [rawText]);

  const totalTopicos = useMemo(() => {
    if (!parsed) return 0;
    return parsed.disciplinas.reduce(
      (acc, d) => acc + countParsedTopics(d.topicos),
      0
    );
  }, [parsed]);

  const nomeFinalPlano =
    customNomePlano.trim() || parsed?.nome || 'Novo Plano de Estudos';

  const isAcaoDestrutiva =
    acaoDisciplinasAntigas === 'excluir_todas' ||
    acaoDisciplinasAntigas === 'excluir_plano';

  const canSubmit =
    Boolean(parsed && parsed.disciplinas.length > 0) &&
    (modo === 'novo' ||
      (modo === 'substituir' && planoRelacionadoId !== 'nenhum'));

  const handleImportar = () => {
    if (!parsed || !canSubmit) return;

    if (isAcaoDestrutiva) {
      const msg =
        acaoDisciplinasAntigas === 'excluir_todas'
          ? 'ATENÇÃO: Você escolheu EXCLUIR PERMANENTEMENTE todas as disciplinas, subpastas e resumos existentes antes de importar. Deseja continuar?'
          : 'ATENÇÃO: Você escolheu EXCLUIR PERMANENTEMENTE as disciplinas e subpastas do plano antigo selecionado. Deseja continuar?';
      if (!confirm(msg)) return;
    }

    const idSelecionado =
      planoRelacionadoId !== 'nenhum' ? Number(planoRelacionadoId) : null;

    startTransition(async () => {
      const res = await importarPlanoEstruturado({
        modo,
        targetConcursoId: modo === 'substituir' ? idSelecionado : null,
        arquivarConcursoId:
          modo === 'novo' && arquivarPlanoAntigo ? idSelecionado : null,
        acaoDisciplinasAntigas,
        agruparPorBloco,
        incluirPrefixoBloco,
        plano: {
          ...parsed,
          nome: nomeFinalPlano,
        },
      });

      if (res?.error) {
        toast.error(res.error);
        return;
      }

      toast.success(
        `Pronto! ${res.disciplinasCriadas} disciplinas e ${res.topicosCriados} subtópicos importados com sucesso!`
      );
      setRawText('');
      setCustomNomePlano('');
      onClose();
      router.refresh();
      if (res.concursoId && onImported) {
        onImported(res.concursoId);
      }
    });
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => !open && !isPending && onClose()}
    >
      <DialogContent className="w-[95vw] max-w-5xl max-h-[92vh] flex flex-col gap-4 p-4 sm:p-6 overflow-hidden rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base sm:text-lg">
            <span className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
              <Upload className="w-4 h-4" />
            </span>
            <span>Importar Plano, Disciplinas e Subtópicos da IA</span>
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            Cole o texto estruturado retornado pela IA, escolha o que fazer com as disciplinas antigas e recrie toda a hierarquia automaticamente.
          </DialogDescription>
        </DialogHeader>

        {/* CORPO PRINCIPAL */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 overflow-y-auto pr-1 flex-1 min-h-0">
          {/* ESQUERDA: COLAGEM + CONFIGURAÇÕES */}
          <div className="lg:col-span-6 flex flex-col gap-3">
            {/* 1. COLAR TEXTO */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                1. Cole aqui o texto da IA
              </label>
              <Textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={`# PLANO DE ESTUDOS: SES-DF 2026\n- Banca: Cebraspe\n\n## P1 — CONHECIMENTOS GERAIS\n### 📘 Língua Portuguesa\n* 📄 1 Interpretação de textos\n* 📄 2 Crase`}
                className="min-h-[150px] lg:min-h-[180px] font-mono text-[11px] leading-relaxed bg-secondary/20 border-border rounded-xl resize-none"
              />
            </div>

            {/* NOME PERSONALIZADO (útil se o texto não tiver "# PLANO DE ESTUDOS:") */}
            <div className="space-y-1">
              <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Nome do Plano (opcional — sobrescreve o detectado)
              </label>
              <Input
                value={customNomePlano}
                onChange={(e) => setCustomNomePlano(e.target.value)}
                placeholder={
                  parsed?.nome || 'Ex: SES-DF NUTRICIONISTA (EDITAL 2026)'
                }
                className="h-9 text-xs rounded-xl bg-secondary/20"
              />
            </div>

            {/* 2. MODO DO PLANO */}
            <div className="space-y-2.5 p-3.5 rounded-xl border border-border bg-secondary/10">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block">
                2. O que fazer com o Plano?
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setModo('novo')}
                  className={cn(
                    'p-2.5 rounded-xl border text-left transition-all space-y-0.5',
                    modo === 'novo'
                      ? 'border-emerald-500/60 bg-emerald-500/10 text-foreground'
                      : 'border-border bg-card/50 text-muted-foreground hover:text-foreground'
                  )}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <FolderPlus className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Criar Novo Plano</span>
                  </div>
                  <p className="text-[10px] text-muted-foreground">
                    Cria um plano novo (e pode arquivar o antigo).
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setModo('substituir')}
                  disabled={todosPlanos.length === 0}
                  className={cn(
                    'p-2.5 rounded-xl border text-left transition-all space-y-0.5 disabled:opacity-50',
                    modo === 'substituir'
                      ? 'border-amber-500/60 bg-amber-500/10 text-foreground'
                      : 'border-border bg-card/50 text-muted-foreground hover:text-foreground'
                  )}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
                    <span>Substituir Plano Atual</span>
                  </div>
                  <p className="text-[10px] text-muted-foreground">
                    Atualiza o plano escolhido com a nova grade.
                  </p>
                </button>
              </div>

              {todosPlanos.length > 0 && (
                <div className="space-y-2 pt-1">
                  {modo === 'novo' && (
                    <label className="flex items-center gap-2 text-xs cursor-pointer">
                      <Checkbox
                        checked={arquivarPlanoAntigo}
                        onCheckedChange={(v) =>
                          setArquivarPlanoAntigo(Boolean(v))
                        }
                      />
                      <span className="flex items-center gap-1">
                        <Archive className="w-3.5 h-3.5 text-muted-foreground" />
                        Arquivar plano antigo selecionado abaixo
                      </span>
                    </label>
                  )}

                  {(modo === 'substituir' ||
                    (modo === 'novo' && arquivarPlanoAntigo) ||
                    acaoDisciplinasAntigas === 'arquivar_plano' ||
                    acaoDisciplinasAntigas === 'excluir_plano') && (
                    <Select
                      value={planoRelacionadoId}
                      onValueChange={setPlanoRelacionadoId}
                    >
                      <SelectTrigger className="h-9 text-xs rounded-xl bg-background">
                        <SelectValue placeholder="Selecione o plano antigo..." />
                      </SelectTrigger>
                      <SelectContent>
                        {todosPlanos.map((p) => (
                          <SelectItem
                            key={p.id}
                            value={String(p.id)}
                            className="text-xs"
                          >
                            🎯 {p.nome} ({p.status})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
              )}
            </div>

            {/* 3. O QUE FAZER COM AS DISCIPLINAS E SUBPASTAS ANTIGAS */}
            <div className="space-y-2.5 p-3.5 rounded-xl border border-border bg-secondary/10">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <FolderArchive className="w-3.5 h-3.5 text-sky-400" />
                3. Disciplinas e subpastas existentes em /disciplinas
              </span>

              <Select
                value={acaoDisciplinasAntigas}
                onValueChange={(v) =>
                  setAcaoDisciplinasAntigas(v as AcaoDisciplinasAntigas)
                }
              >
                <SelectTrigger className="h-9 text-xs rounded-xl bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="arquivar_todas" className="text-xs">
                    📦 Arquivar TODAS as pastas antigas em &ldquo;📦 Arquivo&rdquo; (Recomendado)
                  </SelectItem>
                  <SelectItem value="arquivar_plano" className="text-xs">
                    📦 Arquivar apenas as disciplinas do plano antigo selecionado
                  </SelectItem>
                  <SelectItem value="manter" className="text-xs">
                    📁 Manter disciplinas existentes onde estão (só adicionar novas)
                  </SelectItem>
                  <SelectItem
                    value="excluir_plano"
                    className="text-xs text-rose-400 focus:text-rose-400"
                  >
                    🗑️ Excluir disciplinas e subpastas do plano antigo selecionado
                  </SelectItem>
                  <SelectItem
                    value="excluir_todas"
                    className="text-xs text-rose-400 focus:text-rose-400"
                  >
                    🗑️ Excluir TODAS as disciplinas e subpastas existentes (zerar tudo)
                  </SelectItem>
                </SelectContent>
              </Select>

              {isAcaoDestrutiva && (
                <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-400 flex items-start gap-2">
                  <Trash2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Atenção: excluir apaga permanentemente os cadernos/resumos dentro das pastas selecionadas. Se quiser preservar suas notas, use &ldquo;Arquivar&rdquo;.
                  </span>
                </div>
              )}

              {/* Opções de hierarquia */}
              <div className="space-y-2 pt-1 border-t border-border/60">
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <Checkbox
                    checked={agruparPorBloco}
                    onCheckedChange={(v) => setAgruparPorBloco(Boolean(v))}
                  />
                  <span className="flex items-center gap-1.5">
                    <FolderTree className="w-3.5 h-3.5 text-emerald-400" />
                    Agrupar em pastas por bloco (ex: <strong>📂 P1</strong>,{' '}
                    <strong>📂 P2</strong>, <strong>📂 P3</strong>) em /disciplinas
                  </span>
                </label>

                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <Checkbox
                    checked={incluirPrefixoBloco}
                    onCheckedChange={(v) => setIncluirPrefixoBloco(Boolean(v))}
                  />
                  <span className="text-muted-foreground">
                    Prefixar bloco no nome da disciplina (ex:{' '}
                    <code className="text-foreground">[P1] Língua Portuguesa</code>)
                  </span>
                </label>
              </div>
            </div>
          </div>

          {/* DIREITA: PRÉVIA ESTRUTURADA EM TEMPO REAL */}
          <div className="lg:col-span-6 flex flex-col gap-2 min-h-[260px]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                4. Prévia da Hierarquia Detectada
              </span>
              {parsed && parsed.disciplinas.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 text-[10px]">
                    {parsed.disciplinas.length} disciplinas
                  </Badge>
                  <Badge variant="secondary" className="text-[10px]">
                    {totalTopicos} subtópicos
                  </Badge>
                </div>
              )}
            </div>

            <div className="flex-1 rounded-xl border border-border bg-secondary/20 p-3.5 overflow-y-auto max-h-[470px] space-y-3">
              {!parsed ? (
                <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center text-muted-foreground gap-2 px-4">
                  <BookOpen className="w-7 h-7 opacity-40" />
                  <p className="text-xs font-medium">
                    Cole o texto da IA à esquerda para conferir os blocos, disciplinas e subtópicos antes de importar.
                  </p>
                </div>
              ) : parsed.disciplinas.length === 0 ? (
                <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center text-amber-400 gap-2 px-4">
                  <AlertCircle className="w-6 h-6" />
                  <p className="text-xs font-semibold">
                    Nenhuma disciplina encontrada ainda.
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Use <code>### 📘 Nome da Disciplina</code> (ou comece a linha com 📘/📗) e liste os tópicos com <code>* 📄</code> ou <code>- 📄</code>.
                  </p>
                </div>
              ) : (
                <>
                  {/* Cabeçalho do Plano detectado */}
                  <div className="p-3 rounded-xl bg-card border border-border/80 space-y-1">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="text-sm font-extrabold text-foreground truncate">
                        {nomeFinalPlano}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground pl-6">
                      {parsed.banca && (
                        <span>
                          Banca:{' '}
                          <strong className="text-foreground">
                            {parsed.banca}
                          </strong>
                        </span>
                      )}
                      {parsed.data_prova && (
                        <span>• Prova: {parsed.data_prova}</span>
                      )}
                      <span>• Status: {parsed.status}</span>
                    </div>
                    {parsed.prioridades.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1 pl-6">
                        {parsed.prioridades.map((p, i) => (
                          <Badge
                            key={i}
                            variant="secondary"
                            className="text-[10px] font-normal"
                          >
                            {p}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Lista de Disciplinas e Subtópicos */}
                  <div className="space-y-2">
                    {parsed.disciplinas.map((disc, idx) => {
                      const prevGrupo =
                        idx > 0 ? parsed.disciplinas[idx - 1].grupo : undefined;
                      const showGrupoHeader =
                        disc.grupo && disc.grupo !== prevGrupo;
                      const subCount = countParsedTopics(disc.topicos);

                      return (
                        <React.Fragment key={idx}>
                          {showGrupoHeader && (
                            <div className="pt-1 text-[11px] font-extrabold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                              <span>{agruparPorBloco ? '📂' : '📌'}</span>
                              <span>{disc.grupo}</span>
                            </div>
                          )}
                          <div
                            className={cn(
                              'p-2.5 rounded-xl bg-card/70 border border-border/60 space-y-1.5',
                              agruparPorBloco && disc.grupo && 'ml-3'
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-foreground truncate">
                                {disc.emoji}{' '}
                                {incluirPrefixoBloco && disc.grupo
                                  ? `[${disc.grupo.split('—')[0].trim()}] `
                                  : ''}
                                {disc.title}
                              </span>
                              <Badge
                                variant="outline"
                                className="text-[10px] shrink-0 font-mono"
                              >
                                {subCount} sub.
                              </Badge>
                            </div>
                            {disc.topicos.length > 0 &&
                              renderTopicPreview(disc.topicos, 4)}
                          </div>
                        </React.Fragment>
                      );
                    })}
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
            className={cn(
              'h-9 px-5 text-xs font-bold text-white rounded-xl gap-2',
              isAcaoDestrutiva
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-emerald-500 hover:bg-emerald-600'
            )}
          >
            {isPending ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Aplicando estrutura no Hub...</span>
              </>
            ) : (
              <>
                {isAcaoDestrutiva ? (
                  <Trash2 className="w-3.5 h-3.5" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>
                  {isAcaoDestrutiva
                    ? 'Excluir Antigas e Importar Nova Grade'
                    : modo === 'substituir'
                    ? 'Substituir Plano e Importar'
                    : 'Criar Plano e Importar Tudo'}
                </span>
              </>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
