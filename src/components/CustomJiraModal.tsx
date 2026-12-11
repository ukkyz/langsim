import { useState } from 'react';
import { X } from 'lucide-react';
import { CustomJiraInput, RiskTriggers } from '../types/sdlc';

interface CustomJiraModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLaunch: (input: CustomJiraInput) => void;
}

export function CustomJiraModal({
  isOpen,
  onClose,
  onLaunch,
}: CustomJiraModalProps) {
  const [ticketKey, setTicketKey] = useState('PROJ-5208');
  const [title, setTitle] = useState(
    'Add OAuth2 Partner Webhook & Customer SSN Redaction Service'
  );
  const [description, setDescription] = useState(
    'Implement webhook ingestion from partner CRM, validate JWT role claims, and mask SSN fields before persisting audit logs.'
  );
  const [requester, setRequester] = useState('alex.rivera@enterprise.io');
  const [filesText, setFilesText] = useState(
    'src/auth/partnerJwtGuard.ts\nsrc/webhooks/partnerEvents.ts'
  );
  const [triggers, setTriggers] = useState<RiskTriggers>({
    touchesPiiOrRegulatedData: true,
    modifiesAuthOrAccessControl: true,
    introducesExternalIntegration: true,
    altersCoreInfrastructureOrSchema: false,
  });
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketKey.trim() || !title.trim()) {
      setError('Jira Key and Ticket Summary are required.');
      return;
    }
    const targetFiles = filesText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    onLaunch({
      ticketKey: ticketKey.trim(),
      title: title.trim(),
      description: description.trim(),
      requester: requester.trim(),
      targetFiles,
      suspectedTriggers: triggers,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0F1420]"
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Launch Custom Jira Ticket
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Inject a custom ticket into Node 1 Scope & Risk Triage
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Custom Jira Modal"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3.5 overflow-y-auto p-5 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-medium text-slate-300">
                Jira Ticket Key
              </label>
              <input
                type="text"
                value={ticketKey}
                onChange={(e) => setTicketKey(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-700 bg-[#0B0F17] px-3 py-1.5 font-mono text-slate-100 focus:border-sky-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-300">
                Requester Email
              </label>
              <input
                type="email"
                value={requester}
                onChange={(e) => setRequester(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-700 bg-[#0B0F17] px-3 py-1.5 text-slate-100 focus:border-sky-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-300">
              Ticket Summary
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-700 bg-[#0B0F17] px-3 py-1.5 text-slate-100 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-300">
              Technical Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-700 bg-[#0B0F17] px-3 py-2 text-slate-100 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-300">
              Target Repository Files (one per line)
            </label>
            <textarea
              rows={2}
              value={filesText}
              onChange={(e) => setFilesText(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-700 bg-[#0B0F17] px-3 py-2 font-mono text-[11px] text-slate-100 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1.5 text-[11px] font-medium text-slate-300">
              Detected Compliance Risk Triggers (Uncheck all for Fast-Track)
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(
                [
                  ['touchesPiiOrRegulatedData', 'Touches PII / Regulated Data'],
                  ['modifiesAuthOrAccessControl', 'Modifies Auth / Access Control'],
                  ['introducesExternalIntegration', 'Introduces External Integration'],
                  ['altersCoreInfrastructureOrSchema', 'Alters Core Infra / DB Schema'],
                ] as const
              ).map(([field, label]) => (
                <label
                  key={field}
                  className="flex cursor-pointer items-center gap-2 rounded-md border border-slate-800 bg-[#111622] px-3 py-2 text-[11px] text-slate-200"
                >
                  <input
                    type="checkbox"
                    checked={triggers[field]}
                    onChange={(e) =>
                      setTriggers((p) => ({ ...p, [field]: e.target.checked }))
                    }
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          {error && <p className="text-[11px] text-rose-400">{error}</p>}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-800 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-700 px-3.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-md bg-sky-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-sky-500"
          >
            Launch Into Triage
          </button>
        </div>
      </form>
    </div>
  );
}
