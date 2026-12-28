import React, { useEffect, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Mail, MapPin, Phone, ExternalLink } from 'lucide-react';
import { listPublicProjects, submitPublicInquiry } from '../../lib/repository';
import { formatUserFacingError } from '../../lib/firestoreErrors';
import { safeUrl, type ProjectRecord, type SiteSettingsRecord } from '../../lib/types';

export const ContactPage: React.FC = () => {
  const { settings } = useOutletContext<{ settings: SiteSettingsRecord | null }>();
  const [searchParams] = useSearchParams();
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [projectRef, setProjectRef] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const projectSlugParam = (searchParams.get('project') || '').trim().toLowerCase();
  const topicParam = (searchParams.get('topic') || '').trim().toLowerCase();

  useEffect(() => {
    void listPublicProjects().then((loaded) => {
      setProjects(loaded);
      if (!projectSlugParam) return;
      const match = loaded.find(
        (p) =>
          p.slug.toLowerCase() === projectSlugParam ||
          p.id.toLowerCase() === projectSlugParam ||
          p.title.toLowerCase() === projectSlugParam,
      );
      if (match) {
        setProjectRef((prev) => prev || match.title);
        if (topicParam === 'demo') {
          setSubject((prev) => prev || `Live Demo Request: ${match.title}`);
          setMessage(
            (prev) =>
              prev ||
              `Hello, I would like to request a technical walkthrough and live demonstration of ${match.title}.`,
          );
        } else if (topicParam === 'licensing') {
          setSubject((prev) => prev || `Licensing & Deployment Inquiry: ${match.title}`);
        } else {
          setSubject((prev) => prev || `Inquiry regarding ${match.title}`);
        }
      }
    });
  }, [projectSlugParam, topicParam]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (name.trim().length < 2) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (subject.trim().length < 2) {
      setErrorMsg('Please enter a subject for your inquiry.');
      return;
    }
    if (message.trim().length < 10) {
      setErrorMsg('Please include at least a brief message (10+ characters).');
      return;
    }

    setSubmitting(true);
    try {
      const id = await submitPublicInquiry({ name, email, subject, projectRef, message });
      setSubmittedId(id);
      setName('');
      setEmail('');
      setSubject('');
      setProjectRef('');
      setMessage('');
    } catch (err) {
      setErrorMsg(formatUserFacingError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-5 sm:px-8 py-14 sm:py-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
        {/* Direct Links & Info */}
        <div className="lg:col-span-5 space-y-8">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--ramti-text)]">
              Contact
            </h1>
            <p className="mt-3 text-base text-[var(--ramti-muted)] leading-relaxed">
              Send an inquiry directly to the Innovation Hub headquarters for demonstrations, academic versions, licensing, or technical collaborations.
            </p>
          </div>

          <div className="space-y-4 border-t border-[var(--ramti-border)] pt-6 text-sm">
            {settings?.contactEmail && (
              <a
                href={`mailto:${settings.contactEmail}`}
                className="flex items-center gap-3 text-[var(--ramti-text)] hover:text-[#52A0FF] transition-colors"
              >
                <Mail className="h-4 w-4 text-[#52A0FF] shrink-0" />
                <span className="break-all">{settings.contactEmail}</span>
              </a>
            )}
            {settings?.contactPhone && (
              <div className="flex items-center gap-3 text-[var(--ramti-text)]">
                <Phone className="h-4 w-4 text-[#52A0FF] shrink-0" />
                <span className="font-mono-nums">{settings.contactPhone}</span>
              </div>
            )}
            <div className="flex items-center gap-3 text-[var(--ramti-text)]">
              <MapPin className="h-4 w-4 text-[#52A0FF] shrink-0" />
              <span>{settings?.location || 'Engineering Headquarters'}</span>
            </div>
          </div>

          {settings?.socialLinks && settings.socialLinks.length > 0 && (
            <div className="border-t border-[var(--ramti-border)] pt-6">
              <div className="text-xs font-medium text-[var(--ramti-muted)] mb-3">Direct Links</div>
              <div className="space-y-2">
                {settings.socialLinks.map((link, idx) => {
                  const isMailto = link.url.startsWith('mailto:');
                  const href = isMailto ? link.url : safeUrl(link.url);
                  if (!href) return null;
                  return (
                    <a
                      key={idx}
                      href={href}
                      target={isMailto ? undefined : '_blank'}
                      rel={isMailto ? undefined : 'noopener noreferrer'}
                      className="flex items-center justify-between rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-surface)] px-4 py-2.5 text-sm text-[var(--ramti-text)] hover:border-[#2E8BFF]/60 transition-colors"
                    >
                      <span>{link.label}</span>
                      <ExternalLink className="h-3.5 w-3.5 text-[var(--ramti-muted)]" />
                    </a>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Saved Inquiry Form */}
        <div className="lg:col-span-7">
          <div className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-6 sm:p-8">
            {submittedId ? (
              <div className="py-10 text-center">
                <CheckCircle2 className="h-10 w-10 text-emerald-400 mx-auto mb-4" />
                <h2 className="font-display text-2xl font-semibold text-[var(--ramti-text)]">
                  Inquiry Received
                </h2>
                <p className="mt-2 text-sm text-[var(--ramti-muted)] max-w-md mx-auto">
                  Your message has been delivered securely to the private Innovation Hub inbox. Reference ID:{' '}
                  <span className="font-mono-nums text-[var(--ramti-text)]">{submittedId}</span>
                </p>
                <button
                  type="button"
                  onClick={() => setSubmittedId(null)}
                  className="mt-6 rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-elevated)] px-5 py-2 text-sm font-medium text-[var(--ramti-text)] hover:border-[#2E8BFF]/60"
                >
                  Send Another Inquiry
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5" noValidate>
                <h2 className="font-display text-xl font-semibold text-[var(--ramti-text)]">
                  Send an Inquiry
                </h2>

                {errorMsg && (
                  <div className="rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                    {errorMsg}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="inq-name" className="block text-xs font-medium text-[var(--ramti-muted)] mb-1.5">
                      Full Name *
                    </label>
                    <input
                      id="inq-name"
                      type="text"
                      required
                      maxLength={120}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-3.5 py-2.5 text-sm text-[var(--ramti-text)] focus:border-[#2E8BFF] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="inq-email" className="block text-xs font-medium text-[var(--ramti-muted)] mb-1.5">
                      Email Address *
                    </label>
                    <input
                      id="inq-email"
                      type="email"
                      required
                      maxLength={160}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-3.5 py-2.5 text-sm text-[var(--ramti-text)] focus:border-[#2E8BFF] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="inq-subject" className="block text-xs font-medium text-[var(--ramti-muted)] mb-1.5">
                      Subject *
                    </label>
                    <input
                      id="inq-subject"
                      type="text"
                      required
                      maxLength={180}
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="w-full rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-3.5 py-2.5 text-sm text-[var(--ramti-text)] focus:border-[#2E8BFF] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="inq-proj" className="block text-xs font-medium text-[var(--ramti-muted)] mb-1.5">
                      Related Project
                    </label>
                    <select
                      id="inq-proj"
                      value={projectRef}
                      onChange={(e) => setProjectRef(e.target.value)}
                      className="w-full rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-3.5 py-2.5 text-sm text-[var(--ramti-text)] focus:border-[#2E8BFF] focus:outline-none"
                    >
                      <option value="">General Inquiry</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.title}>{p.title}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="inq-msg" className="block text-xs font-medium text-[var(--ramti-muted)] mb-1.5">
                    Message *
                  </label>
                  <textarea
                    id="inq-msg"
                    rows={5}
                    required
                    maxLength={3000}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Describe your inquiry, target project, or collaboration details..."
                    className="w-full rounded-md border border-[var(--ramti-border)] bg-[var(--ramti-bg)] px-3.5 py-2.5 text-sm text-[var(--ramti-text)] focus:border-[#2E8BFF] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center rounded-md bg-[#2E8BFF] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#52A0FF] disabled:bg-[#2E8BFF]/40 transition-colors"
                >
                  {submitting ? 'Sending…' : 'Send Inquiry'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
