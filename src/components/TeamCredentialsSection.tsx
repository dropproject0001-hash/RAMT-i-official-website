import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useVisualConfig } from '../contexts/VisualConfigContext';
import type { VisualExecutiveProfile } from '../lib/visualConfig';
import { SafeImage } from './SafeImage';

interface TeamCredentialsSectionProps {
  variant?: 'editorial' | 'hub';
}

function getInitials(name: string): string {
  return name
    .replace(/\([^)]*\)/g, '')
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

export const TeamCredentialsSection: React.FC<TeamCredentialsSectionProps> = ({
  variant = 'editorial',
}) => {
  const { config } = useVisualConfig();
  const team: VisualExecutiveProfile[] = config.executives.filter((e) => e.visible);

  if (team.length === 0) return null;

  if (variant === 'hub') {
    return (
      <section
        id="leadership"
        aria-labelledby="leadership-heading-hub"
        className="border-t border-[var(--ramti-border)] pt-14 space-y-8"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <div className="font-mono-nums text-[11px] uppercase tracking-[0.2em] text-[#52A0FF] flex items-center gap-2">
              <ShieldCheck className="h-3.5 w-3.5" />
              RAMT-INNOVATIONS Leadership &amp; Team Credentials
            </div>
            <h2
              id="leadership-heading-hub"
              className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ramti-text)]"
            >
              Founders &amp; Core Engineering Team
            </h2>
            <p className="text-sm text-[var(--ramti-muted)] leading-relaxed">
              Verified engineering, automotive electrical diagnostics, ECU remapping, and operational leadership behind RAMT-INNOVATIONS.
            </p>
          </div>
          <Link
            to="/chat-hub"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52A0FF] hover:opacity-80 transition-opacity shrink-0"
          >
            Consult Leadership Panel
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {team.map((member, idx) => {
            const initials = getInitials(member.name);
            return (
              <article
                key={member.id}
                data-testid={`team-card-${member.id}`}
                className="rounded-xl border border-[var(--ramti-border)] bg-[var(--ramti-surface)] p-6 flex flex-col justify-between space-y-5"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="h-14 w-14 rounded-full overflow-hidden border border-[#2E8BFF]/40 bg-[#0B0E14] flex items-center justify-center shrink-0">
                        {member.avatarUrl ? (
                          <SafeImage
                            src={member.avatarUrl}
                            alt={member.name}
                            className="h-full w-full object-cover"
                            style={{
                              objectPosition: `${member.focalX}% ${member.focalY}%`,
                              transform: `scale(${member.zoom})`,
                              transformOrigin: `${member.focalX}% ${member.focalY}%`,
                            }}
                          />
                        ) : (
                          <span className="font-display text-base font-bold text-[#52A0FF]">
                            {initials}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <span className="inline-block font-mono-nums text-[10px] font-semibold uppercase tracking-[0.16em] text-[#52A0FF]">
                          {String(idx + 1).padStart(2, '0')} · {member.roleBadge}
                        </span>
                        <h3 className="font-display text-lg font-bold text-[var(--ramti-text)] leading-tight">
                          {member.name}
                        </h3>
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-[var(--ramti-border)]/80 pt-3 space-y-1">
                    <div className="text-sm font-semibold text-[var(--ramti-text)]">
                      {member.designation}
                    </div>
                    <div className="text-xs text-[#52A0FF] font-medium">
                      {member.category}
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-[var(--ramti-muted)]">
                    {member.summary}
                  </p>
                </div>

                <div className="border-t border-[var(--ramti-border)]/80 pt-4 space-y-2">
                  <div className="font-mono-nums text-[10px] uppercase tracking-wider text-[var(--ramti-muted)]">
                    Verified Credentials
                  </div>
                  <ul className="space-y-1.5">
                    {member.credentials.map((cred, credIdx) => (
                      <li
                        key={credIdx}
                        className="flex items-start gap-2 text-xs text-[var(--ramti-text)] leading-snug"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#52A0FF] shrink-0 mt-0.5" />
                        <span>{cred}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <section
      id="leadership"
      aria-labelledby="leadership-heading-editorial"
      className="py-24 sm:py-32 px-5 sm:px-10 rule-t"
      style={{ backgroundColor: 'var(--bg-alt)', color: 'var(--ink)' }}
    >
      <div className="max-w-[1440px] mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-10 rule-b mb-12">
          <div>
            <div className="text-[12px] font-mono mb-2" style={{ color: 'var(--ink-subtle)' }}>
              RAMT-INNOVATIONS Leadership
            </div>
            <h2
              id="leadership-heading-editorial"
              className="font-display text-3xl sm:text-5xl font-medium tracking-[-0.03em]"
            >
              Verified Team Credentials
            </h2>
          </div>
          <Link to="/about" className="link-line text-[14px] font-medium self-start sm:self-auto">
            <span>Full company &amp; leadership profile</span>
            <span aria-hidden="true">→</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-x-10 gap-y-12">
          {team.map((member, idx) => {
            const initials = getInitials(member.name);
            return (
              <article
                key={member.id}
                data-testid={`team-card-${member.id}`}
                className="flex flex-col justify-between space-y-6 pb-8 lg:pb-0 border-b lg:border-b-0 border-[var(--rule)]"
              >
                <div className="space-y-5">
                  <div className="flex items-center justify-between pb-3 rule-b">
                    <span className="font-mono text-[12px]" style={{ color: 'var(--ink-subtle)' }}>
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span
                      className="font-mono text-[11px] uppercase tracking-[0.14em]"
                      style={{ color: 'var(--accent)' }}
                    >
                      {member.roleBadge}
                    </span>
                  </div>

                  <div className="flex items-center gap-4">
                    <div
                      className="h-16 w-16 rounded-full overflow-hidden border flex items-center justify-center shrink-0"
                      style={{ borderColor: 'var(--rule)', backgroundColor: 'var(--bg)' }}
                    >
                      {member.avatarUrl ? (
                        <SafeImage
                          src={member.avatarUrl}
                          alt={member.name}
                          className="h-full w-full object-cover"
                          style={{
                            objectPosition: `${member.focalX}% ${member.focalY}%`,
                            transform: `scale(${member.zoom})`,
                            transformOrigin: `${member.focalX}% ${member.focalY}%`,
                          }}
                        />
                      ) : (
                        <span
                          className="font-display text-lg font-medium tracking-tight"
                          style={{ color: 'var(--ink)' }}
                        >
                          {initials}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-2xl font-medium tracking-[-0.02em] leading-tight">
                        {member.name}
                      </h3>
                      <p className="text-[13px] font-medium mt-1" style={{ color: 'var(--accent)' }}>
                        {member.designation}
                      </p>
                    </div>
                  </div>

                  <p className="text-[13px] font-mono" style={{ color: 'var(--ink-subtle)' }}>
                    {member.category}
                  </p>

                  <p className="text-[14px] leading-[1.65]" style={{ color: 'var(--ink-muted)' }}>
                    {member.summary}
                  </p>
                </div>

                <div className="pt-4 rule-t space-y-2.5">
                  <div
                    className="font-mono text-[11px] uppercase tracking-[0.14em]"
                    style={{ color: 'var(--ink-subtle)' }}
                  >
                    Verified Credentials
                  </div>
                  <ul className="space-y-2">
                    {member.credentials.map((cred, credIdx) => (
                      <li
                        key={credIdx}
                        className="flex items-start gap-2.5 text-[13px] leading-snug"
                        style={{ color: 'var(--ink)' }}
                      >
                        <CheckCircle2
                          className="h-3.5 w-3.5 shrink-0 mt-0.5"
                          style={{ color: 'var(--accent)' }}
                        />
                        <span>{cred}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};
