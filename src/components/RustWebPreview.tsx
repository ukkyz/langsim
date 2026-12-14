import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  CircleDot,
  Clock3,
  Cpu,
  Layers3,
  Play,
  Radio,
  ShieldCheck,
  Sparkles,
  Workflow,
} from 'lucide-react';

type AgentState = 'Working' | 'Waiting' | 'Review';

const stages = [
  { label: 'Ticket intake', agent: 'Laravel Rust', icon: CheckCircle2 },
  { label: 'Scope & risk triage', agent: 'Rig · Triage', icon: CheckCircle2 },
  { label: 'Architecture review', agent: 'Rig · Specialists', icon: CircleDot },
  { label: 'Implementation', agent: 'Rig · Coding team', icon: Bot },
  { label: 'Verify & release', agent: 'Rig · Release', icon: ShieldCheck },
];

const initialAgents: { name: string; specialty: string; initials: string; tone: string; status: AgentState }[] = [
  { name: 'Triage', specialty: 'Scope & risk', initials: 'TR', tone: 'cyan', status: 'Waiting' },
  { name: 'Privacy', specialty: 'Data controls', initials: 'PR', tone: 'violet', status: 'Waiting' },
  { name: 'Security', specialty: 'Threat review', initials: 'SE', tone: 'rose', status: 'Waiting' },
  { name: 'Infrastructure', specialty: 'Reliability', initials: 'IN', tone: 'amber', status: 'Waiting' },
  { name: 'Implementation', specialty: 'Scoped changes', initials: 'IM', tone: 'emerald', status: 'Waiting' },
  { name: 'Verifier', specialty: 'Tests & SAST', initials: 'VE', tone: 'blue', status: 'Waiting' },
];

const activity = [
  { time: '09:42:18', title: 'Parallel review started', detail: 'Privacy, Security, and Infrastructure agents dispatched', tone: 'violet' },
  { time: '09:42:16', title: 'Ticket classified as HIGH risk', detail: 'PAY-481 · external integration + regulated data', tone: 'amber' },
  { time: '09:42:12', title: 'Workflow checkpoint persisted', detail: 'thread_pay-481 · checkpoint 002', tone: 'emerald' },
];

const statTone: Record<string, string> = {
  sky: 'text-sky-300', violet: 'text-violet-300', amber: 'text-amber-300', emerald: 'text-emerald-300',
};
const agentTone: Record<string, string> = {
  cyan: 'border-cyan-400/15 bg-cyan-400/[0.08] text-cyan-200',
  violet: 'border-violet-400/15 bg-violet-400/[0.08] text-violet-200',
  rose: 'border-rose-400/15 bg-rose-400/[0.08] text-rose-200',
  amber: 'border-amber-400/15 bg-amber-400/[0.08] text-amber-200',
  emerald: 'border-emerald-400/15 bg-emerald-400/[0.08] text-emerald-200',
  blue: 'border-blue-400/15 bg-blue-400/[0.08] text-blue-200',
};
const activityTone: Record<string, string> = {
  violet: 'bg-violet-400', amber: 'bg-amber-400', emerald: 'bg-emerald-400',
};

interface RustThreadResponse {
  thread_id: string;
  ticket_key: string;
  ticket_title: string;
  current_node: string;
  checkpoint_number: number;
  awaiting_approval: boolean;
  completed_nodes: string[];
  approvals: Array<{ gate: string; decision: string; reviewer: string; rationale: string }>;
  agent_findings: Array<{ specialist: string; report: string }>;
}

async function engineRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...init?.headers },
  });
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || `Engine request failed (${response.status})`);
  return payload;
}

const stageForNode: Record<string, number> = {
  start: 0, triage: 1, app_owner_gate: 1, architecture_review: 2, remediation: 2,
  architect_gate: 2, commit_adr: 3, coding_orchestrator: 3, repo_explorer: 3,
  coder: 3, verifier: 4, shell_gate: 4, scope_guard: 4, tech_lead_gate: 4,
  release_packager: 4, cab_gate: 4, end: 4,
};

function approvalForNode(node: string): { decision: string; label: string; gate: string } {
  const decisions: Record<string, { decision: string; label: string; gate: string }> = {
    app_owner_gate: { decision: 'CONFIRM_PATH', label: 'Confirm route', gate: 'GATE 1 · APP OWNER' },
    architect_gate: { decision: 'APPROVE_ADR', label: 'Approve ADR', gate: 'GATE 2 · ARCHITECTURE' },
    shell_gate: { decision: 'ALLOW_ONCE', label: 'Allow once', gate: 'SHELL GATE' },
    tech_lead_gate: { decision: 'APPROVE_PR', label: 'Approve PR', gate: 'GATE 3 · TECH LEAD' },
    cab_gate: { decision: 'APPROVE_DEPLOY', label: 'Authorize deploy', gate: 'GATE 4 · CAB' },
  };
  return decisions[node] || { decision: 'CONFIRM_PATH', label: 'Approve & continue', gate: 'HUMAN APPROVAL' };
}

function agentsAtNode(node: string) {
  const activeNames = node === 'triage' ? ['Triage']
    : node === 'architecture_review' ? ['Privacy', 'Security', 'Infrastructure']
      : ['coding_orchestrator', 'repo_explorer', 'coder'].includes(node) ? ['Implementation']
        : node === 'verifier' ? ['Verifier'] : [];
  return initialAgents.map((agent) => ({ ...agent, status: activeNames.includes(agent.name) ? 'Working' as const : 'Waiting' as const }));
}

export function RustWebPreview() {
  const [agents, setAgents] = useState(initialAgents);
  const [approvalOpen, setApprovalOpen] = useState(true);
  const [started, setStarted] = useState(false);
  const [apiStatus, setApiStatus] = useState<'checking' | 'connected' | 'offline'>('checking');
  const [apiMessage, setApiMessage] = useState('Checking Laravel Rust API…');
  const [thread, setThread] = useState<RustThreadResponse | null>(null);
  const [requestBusy, setRequestBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const connect = async () => {
      try {
        await engineRequest<{ ok: boolean }>('/api/engine/health');
        const savedThreadId = window.localStorage.getItem('langsim.rustThreadId');
        let activeThread: RustThreadResponse | null = null;
        if (savedThreadId) {
          try {
            activeThread = await engineRequest<RustThreadResponse>(`/api/engine/threads/${encodeURIComponent(savedThreadId)}`);
          } catch {
            window.localStorage.removeItem('langsim.rustThreadId');
          }
        }
        if (!activeThread) {
          activeThread = await engineRequest<RustThreadResponse>('/api/engine/threads', {
            method: 'POST',
            body: JSON.stringify({ ticket_key: 'PAY-481', title: 'PCI billing webhook', fast_track_eligible: false }),
          });
          window.localStorage.setItem('langsim.rustThreadId', activeThread.thread_id);
        }
        if (cancelled) return;
        setThread(activeThread);
        setAgents(agentsAtNode(activeThread.current_node));
        setStarted(activeThread.checkpoint_number > 0);
        setApiStatus('connected');
        setApiMessage(`Connected · ${activeThread.thread_id}`);
      } catch (error) {
        if (cancelled) return;
        setApiStatus('offline');
        setApiMessage(error instanceof Error ? error.message : 'Laravel Rust API is unavailable');
        retryTimer = setTimeout(() => void connect(), 3000);
      }
    };
    void connect();
    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, []);

  const advance = async () => {
    setStarted(true);
    if (apiStatus === 'connected' && thread) {
      setRequestBusy(true);
      try {
        const updated = await engineRequest<RustThreadResponse>(`/api/engine/threads/${encodeURIComponent(thread.thread_id)}/step`, { method: 'POST', body: '{}' });
        setThread(updated);
        setAgents(agentsAtNode(updated.current_node));
        setApiMessage(`Connected · checkpoint ${updated.checkpoint_number}`);
      } catch (error) {
        setApiMessage(error instanceof Error ? error.message : 'Could not advance workflow');
      } finally {
        setRequestBusy(false);
      }
      return;
    }
    setApprovalOpen(false);
    setAgents((current) => current.map((agent) =>
      agent.name === 'Privacy' || agent.name === 'Security' || agent.name === 'Infrastructure'
        ? { ...agent, status: 'Waiting' }
        : agent.name === 'Implementation' ? { ...agent, status: 'Working' } : agent
    ));
  };

  const approvalVisible = apiStatus === 'connected' ? Boolean(thread?.awaiting_approval) : approvalOpen;
  const activeStageIndex = apiStatus === 'connected' && thread
    ? (stageForNode[thread.current_node] ?? 0)
    : (started ? 3 : 2);
  const gateAction = thread ? approvalForNode(thread.current_node) : null;

  const approve = async () => {
    if (apiStatus === 'connected' && thread?.awaiting_approval) {
      const action = approvalForNode(thread.current_node);
      setRequestBusy(true);
      try {
        const updated = await engineRequest<RustThreadResponse>(`/api/engine/threads/${encodeURIComponent(thread.thread_id)}/resume`, {
          method: 'POST',
          body: JSON.stringify({ decision: action.decision, reviewer: 'Local reviewer', rationale: 'Approved in LangSim Rust control room.' }),
        });
        setThread(updated);
        setApiMessage(`Approval saved · checkpoint ${updated.checkpoint_number}`);
      } catch (error) {
        setApiMessage(error instanceof Error ? error.message : 'Could not save approval');
      } finally {
        setRequestBusy(false);
      }
      return;
    }
    setApprovalOpen(false);
    setStarted(true);
  };

  return (
    <div className="min-h-screen bg-[#080d16] text-slate-100">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[220px] flex-col border-r border-slate-800/80 bg-[#0b111c] px-4 py-5 lg:flex">
        <a href="/simulator" className="mb-9 flex items-center gap-3 px-2 text-slate-100 no-underline">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-orange-400/20 bg-orange-400/10 text-orange-300"><Cpu size={19} /></span>
          <span><span className="block text-[13px] font-bold tracking-wide">LANGSIM</span><span className="text-[10px] text-slate-500">RUST CONTROL PLANE</span></span>
        </a>
        <div className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-600">Workspace</div>
        <nav className="space-y-1 text-[13px]">
          <a href="#overview" className="flex items-center gap-3 rounded-lg border border-sky-400/15 bg-sky-400/[0.08] px-3 py-2.5 font-medium text-sky-200 no-underline"><Activity size={16} /> Overview</a>
          <a href="#workflow" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-slate-400 no-underline hover:bg-slate-800/50"><Workflow size={16} /> Workflows <span className="ml-auto rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">4</span></a>
          <a href="#agents" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-slate-400 no-underline hover:bg-slate-800/50"><Bot size={16} /> Agents</a>
          <a href="#activity" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-slate-400 no-underline hover:bg-slate-800/50"><Radio size={16} /> Live activity</a>
        </nav>
        <div className="mt-auto rounded-xl border border-slate-800 bg-[#0e1623] p-3.5">
          <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold text-slate-300"><Layers3 size={14} className="text-orange-300" /> Runtime stack</div>
          <div className="space-y-2 text-[10px] text-slate-500"><div className="flex justify-between"><span>Web</span><span className="text-slate-300">Laravel Rust</span></div><div className="flex justify-between"><span>Agents</span><span className="text-slate-300">Rig</span></div><div className="flex justify-between"><span>Visuals</span><span className="text-slate-300">Bevy</span></div></div>
          <div className={`mt-3 flex items-center gap-1.5 border-t border-slate-800 pt-3 text-[10px] ${apiStatus === 'connected' ? 'text-emerald-300' : apiStatus === 'checking' ? 'text-amber-300' : 'text-rose-300'}`} title={apiMessage}><span className={`h-1.5 w-1.5 rounded-full ${apiStatus === 'connected' ? 'bg-emerald-400' : apiStatus === 'checking' ? 'bg-amber-400' : 'bg-rose-400'}`} /> {apiStatus === 'connected' ? 'Laravel Rust API connected' : apiStatus === 'checking' ? 'Connecting to Rust API…' : 'Rust API offline · demo mode'}</div>
        </div>
      </aside>

      <main id="overview" className="min-h-screen lg:ml-[220px]">
        <header className="sticky top-0 z-10 flex h-[62px] items-center justify-between border-b border-slate-800/80 bg-[#080d16]/90 px-5 backdrop-blur-xl md:px-8">
          <div className="flex items-center gap-3 text-xs text-slate-500"><a href="/simulator" className="inline-flex items-center gap-1.5 text-slate-400 no-underline hover:text-white"><ArrowLeft size={14} /> Simulator</a><span>/</span><span className="text-slate-200">Overview</span></div>
          <div className="flex items-center gap-2"><span className="hidden rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1 text-[10px] text-slate-400 sm:inline-flex">{apiStatus === 'connected' ? 'RUST API' : 'DEMO MODE'}</span><span className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] ${apiStatus === 'connected' ? 'border-emerald-400/15 bg-emerald-400/[0.06] text-emerald-300' : apiStatus === 'checking' ? 'border-amber-400/15 bg-amber-400/[0.06] text-amber-300' : 'border-rose-400/15 bg-rose-400/[0.06] text-rose-300'}`} title={apiMessage}><span className={`h-1.5 w-1.5 rounded-full ${apiStatus === 'checking' ? 'animate-pulse' : ''} ${apiStatus === 'connected' ? 'bg-emerald-400' : apiStatus === 'checking' ? 'bg-amber-400' : 'bg-rose-400'}`} />{apiStatus === 'connected' ? 'API connected' : apiStatus === 'checking' ? 'Connecting' : 'API offline'}</span></div>
        </header>

        <div className="mx-auto max-w-[1500px] px-5 py-7 md:px-8 md:py-9">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div><div className="mb-2 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.17em] text-orange-300"><Sparkles size={13} /> LangSim · Rust web preview</div><h1 className="text-2xl font-semibold tracking-tight text-slate-50 md:text-[30px]">Runtime overview</h1><p className="mt-1.5 text-sm text-slate-500">Agentic SDLC governance, checkpoints, and human approvals.</p></div>
            <button type="button" onClick={() => void advance()} disabled={requestBusy || (apiStatus === 'connected' && Boolean(thread?.awaiting_approval))} className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-xs font-semibold text-slate-950 shadow-lg shadow-sky-950/30 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"><Play size={14} fill="currentColor" /> {requestBusy ? 'Saving…' : started || thread?.checkpoint_number ? 'Advance one step' : 'Run workflow'}</button>
          </div>

          <div className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
            {[
              { label: 'Active workflows', value: started ? '09' : '12', note: '+2 this hour', icon: Workflow, color: 'sky' },
              { label: 'Agents working', value: apiStatus === 'connected' ? (thread?.current_node.includes('architecture') ? '3 / 7' : '1 / 7') : started ? '1 / 7' : '3 / 7', note: 'Across 4 agent groups', icon: Bot, color: 'violet' },
              { label: 'Awaiting approval', value: apiStatus === 'connected' ? (thread?.awaiting_approval ? '01' : '00') : approvalOpen ? '03' : '02', note: 'Human gates in active runs', icon: ShieldCheck, color: 'amber' },
              { label: 'Median run time', value: '2m 41s', note: '−12% vs last week', icon: Clock3, color: 'emerald' },
            ].map((stat) => <div key={stat.label} className="rounded-xl border border-slate-800/90 bg-[#0c1320] p-4 md:p-5"><div className="mb-4 flex items-center justify-between"><span className="text-[11px] text-slate-500">{stat.label}</span><stat.icon size={16} className={statTone[stat.color]} /></div><div className="text-[25px] font-semibold tracking-tight text-slate-100">{stat.value}</div><div className="mt-1 text-[10px] text-slate-500">{stat.note}</div></div>)}
          </div>

          <div className="grid gap-5 2xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,0.8fr)]">
            <section id="workflow" className="overflow-hidden rounded-xl border border-slate-800/90 bg-[#0c1320]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 px-5 py-4"><div><div className="flex items-center gap-2 text-sm font-semibold text-slate-100"><span className="font-mono text-sky-300">{thread?.ticket_key || 'PAY-481'}</span><span className="text-slate-700">/</span> {thread?.ticket_title || 'PCI billing webhook'}</div><div className="mt-1 text-[11px] text-slate-500">Enterprise change · {apiStatus === 'connected' ? `Checkpoint ${thread?.checkpoint_number ?? 0} · ${thread?.thread_id}` : 'Demo workflow · local preview'}</div></div><span className="rounded-md border border-amber-400/20 bg-amber-400/[0.07] px-2 py-1 text-[10px] font-medium text-amber-200">HIGH RISK</span></div>
              <div className="p-5 md:p-6">
                <div className="mb-5 flex items-center justify-between"><div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Workflow graph</div><div className="flex items-center gap-3 text-[10px] text-slate-500"><span className="flex items-center gap-1.5"><i className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Complete</span><span className="flex items-center gap-1.5"><i className="h-1.5 w-1.5 rounded-full bg-sky-400" /> Active</span></div></div>
                <div className="space-y-0">
                  {stages.map((stage, index) => {
                    const current = index === activeStageIndex;
                    const complete = apiStatus === 'connected' ? index < activeStageIndex : (started ? index < 3 : index < 2);
                    const Icon = stage.icon;
                    return <div key={stage.label} className="relative flex min-h-[67px] gap-4">
                      {index < stages.length - 1 && <span className={`absolute left-[15px] top-8 h-[42px] w-px ${complete ? 'bg-emerald-400/45' : 'bg-slate-800'}`} />}
                      <span className={`relative z-[1] mt-0.5 flex h-[31px] w-[31px] shrink-0 items-center justify-center rounded-full border ${complete ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300' : current ? 'border-sky-400/35 bg-sky-400/10 text-sky-300 shadow-[0_0_20px_rgba(56,189,248,0.12)]' : 'border-slate-700/70 bg-slate-900 text-slate-600'}`}><Icon size={14} className={current ? 'animate-pulse' : ''} /></span>
                      <div className="min-w-0 flex-1 border-b border-slate-800/60 pb-3"><div className="flex flex-wrap items-center justify-between gap-2"><div><div className={`text-xs font-medium ${complete || current ? 'text-slate-200' : 'text-slate-500'}`}>{stage.label}</div><div className="mt-1 text-[10px] text-slate-600">{stage.agent}</div></div><span className={`text-[10px] ${complete ? 'text-emerald-300' : current ? 'text-sky-300' : 'text-slate-600'}`}>{complete ? 'Complete' : current ? (approvalVisible ? 'Human review' : 'Active') : 'Queued'}</span></div></div>
                    </div>;
                  })}
                </div>
                <div className="mt-2 rounded-lg border border-slate-800 bg-[#0a101a] px-3.5 py-3"><div className="flex items-center justify-between text-[10px]"><span className="font-medium text-slate-300">Checkpoint {thread?.checkpoint_number ?? '002'}</span><span className="font-mono text-slate-500">{thread?.thread_id || 'ckpt_002'} · persisted</span></div><div className="mt-2 h-1 overflow-hidden rounded-full bg-slate-800"><div className={`h-full rounded-full bg-gradient-to-r from-sky-500 to-indigo-400 transition-all ${started ? 'w-[72%]' : 'w-[46%]'}`} /></div></div>
              </div>
            </section>

            <section id="agents" className="rounded-xl border border-slate-800/90 bg-[#0c1320]">
              <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-4"><div><h2 className="text-sm font-semibold">Agent team</h2><p className="mt-1 text-[10px] text-slate-500">Rig runtime · 7 registered skills</p></div><button type="button" className="rounded-md border border-slate-700 px-2 py-1 text-[10px] text-slate-400 hover:text-white">View agents <ArrowRight size={11} className="ml-1 inline" /></button></div>
              <div className="divide-y divide-slate-800/60 px-5">
                {agents.map((agent) => <div key={agent.name} className="flex items-center gap-3 py-3"><div className={`flex h-8 w-8 items-center justify-center rounded-lg border text-[10px] font-semibold ${agentTone[agent.tone]}`}>{agent.initials}</div><div className="min-w-0 flex-1"><div className="text-[11px] font-medium text-slate-200">{agent.name}</div><div className="mt-0.5 text-[10px] text-slate-600">{agent.specialty}</div></div><span className={`flex items-center gap-1.5 text-[10px] ${agent.status === 'Working' ? 'text-sky-300' : agent.status === 'Review' ? 'text-amber-300' : 'text-slate-600'}`}><i className={`h-1.5 w-1.5 rounded-full ${agent.status === 'Working' ? 'animate-pulse bg-sky-400' : agent.status === 'Review' ? 'bg-amber-400' : 'bg-slate-600'}`} />{agent.status}</span></div>)}
              </div>
              {Boolean(thread?.agent_findings?.length) && <div className="mx-5 mt-2 space-y-2">{thread?.agent_findings.map((finding) => <div key={finding.specialist} className="rounded-lg border border-indigo-400/10 bg-indigo-400/[0.04] p-3"><div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-indigo-200">{finding.specialist} finding</div><p className="line-clamp-3 text-[10px] leading-relaxed text-slate-400">{finding.report}</p></div>)}</div>}
              <div className="mx-5 mb-5 mt-3 flex items-center gap-2 rounded-lg border border-indigo-400/10 bg-indigo-400/[0.04] p-3 text-[10px] text-slate-400"><Sparkles size={13} className="shrink-0 text-indigo-300" />Memory is scoped to workflow threads; agent roles receive isolated skill instructions.</div>
            </section>
          </div>

          <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(300px,0.75fr)]">
            <section id="activity" className="rounded-xl border border-slate-800/90 bg-[#0c1320]">
              <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-4"><div><h2 className="text-sm font-semibold">Execution stream</h2><p className="mt-1 text-[10px] text-slate-500">Live workflow events · newest first</p></div><span className="flex items-center gap-1.5 text-[10px] text-emerald-300"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> streaming</span></div>
              <div className="divide-y divide-slate-800/60 px-5">{activity.map((item) => <div key={item.time} className="flex gap-3 py-3.5"><span className="mt-0.5 w-[55px] shrink-0 font-mono text-[9px] text-slate-600">{item.time}</span><span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${activityTone[item.tone]}`} /><div><div className="text-[11px] font-medium text-slate-300">{item.title}</div><div className="mt-1 text-[10px] text-slate-600">{item.detail}</div></div></div>)}</div>
            </section>
            <section className="rounded-xl border border-amber-400/20 bg-gradient-to-br from-amber-400/[0.06] to-[#0c1320] p-5">
              <div className="mb-4 flex items-center justify-between"><span className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-200"><ShieldCheck size={14} /> Human approval gate</span><span className="rounded bg-amber-400/10 px-1.5 py-1 text-[9px] font-semibold text-amber-200">{apiStatus === 'connected' && thread?.awaiting_approval ? gateAction?.gate : 'GATE QUEUE'}</span></div>
              {approvalVisible ? <><h2 className="text-sm font-semibold text-slate-100">{apiStatus === 'connected' ? `Approval required · ${thread?.current_node.replaceAll('_', ' ')}` : 'Architecture sign-off'}</h2><p className="mt-2 text-[11px] leading-relaxed text-slate-400">{apiStatus === 'connected' ? 'The Rust workflow is paused at a human-in-the-loop gate. Approve to persist the decision and resume from this checkpoint.' : 'Demo review panel. Connect the Laravel Rust API to persist approval decisions in the engine.'}</p><div className="mt-4 rounded-lg border border-slate-800 bg-[#080d16]/70 p-3"><div className="flex items-center justify-between text-[10px]"><span className="text-slate-500">Workflow thread</span><span className="font-mono text-slate-300">{thread?.thread_id || 'PAY-481 · demo'}</span></div><div className="mt-2 flex items-center gap-1.5 text-[10px] text-emerald-300"><Check size={12} /> Checkpoint {thread?.checkpoint_number ?? '002'} persisted</div></div><div className="mt-4 flex gap-2"><button type="button" disabled={requestBusy} onClick={() => void approve()} className="flex-1 rounded-lg bg-emerald-500 px-3 py-2.5 text-[10px] font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50">{requestBusy ? 'Saving…' : apiStatus === 'connected' ? (gateAction?.label || 'Approve & continue') : 'Approve demo gate'}</button>{apiStatus !== 'connected' && <button type="button" onClick={() => setApprovalOpen(false)} className="rounded-lg border border-slate-700 px-3 py-2.5 text-[10px] font-medium text-slate-300 hover:bg-slate-800/50">Review later</button>}</div></> : <div className="flex min-h-[180px] flex-col items-center justify-center text-center"><span className={`mb-3 flex h-10 w-10 items-center justify-center rounded-full border ${apiStatus === 'connected' ? 'border-sky-400/20 bg-sky-400/[0.07] text-sky-300' : 'border-emerald-400/20 bg-emerald-400/[0.07] text-emerald-300'}`}>{apiStatus === 'connected' ? <Clock3 size={18} /> : <CheckCircle2 size={18} />}</span><div className="text-xs font-medium text-slate-200">{apiStatus === 'connected' ? 'No approval pending' : 'Demo approval recorded'}</div><div className="mt-1 text-[10px] text-slate-500">{apiStatus === 'connected' ? `Engine at ${thread?.current_node.replaceAll('_', ' ') || 'starting'}. Advance the workflow to reach its next gate.` : 'Workflow can proceed in demo mode.'}</div>{apiStatus === 'connected' && <button type="button" disabled={requestBusy} onClick={() => void advance()} className="mt-4 rounded-md border border-slate-700 px-3 py-2 text-[10px] text-slate-300 hover:bg-slate-800/50 disabled:opacity-50">Advance Rust engine</button>}{apiStatus !== 'connected' && <button type="button" onClick={() => setApprovalOpen(true)} className="mt-4 text-[10px] text-sky-300 hover:text-sky-200">Reset demo state</button>}</div>}
            </section>
          </div>

          <footer className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 py-4 text-[10px] text-slate-600"><span className="flex items-center gap-2"><span className="font-mono">langsim-engine</span><span>·</span><span>{apiStatus === 'connected' ? 'Laravel Rust API' : 'local demo data'}</span></span><span className="flex items-center gap-2"><ArrowDownRight size={12} /> {apiMessage}</span></footer>
        </div>
      </main>
    </div>
  );
}
