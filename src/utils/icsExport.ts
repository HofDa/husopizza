import type { BakeSession } from '../types/pizza';

function formatIcsUtc(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    date.getUTCFullYear().toString() +
    pad(date.getUTCMonth() + 1) +
    pad(date.getUTCDate()) +
    'T' +
    pad(date.getUTCHours()) +
    pad(date.getUTCMinutes()) +
    pad(date.getUTCSeconds()) +
    'Z'
  );
}

function escapeIcsText(input: string): string {
  return input
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

/**
 * Generates an RFC 5545 .ics calendar file containing all steps in the baking session
 * with VALARM reminders so smartphones notify reliably even if the PWA is closed.
 */
export function generateSessionIcs(session: BakeSession): string {
  const nowStamp = formatIcsUtc(new Date());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HusoPizza//Pizzateig Backplan//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(`HusoPizza: ${session.recipeName}`)}`,
  ];

  session.steps.forEach((step, idx) => {
    const start = new Date(step.scheduledAt);
    // Calendar event block: 15 minutes visual duration (or 30 min for bake)
    const blockMin = step.category === 'bake' ? 30 : 15;
    const end = new Date(start.getTime() + blockMin * 60_000);
    const uid = `${session.id}-step-${idx}@husopizza.app`;

    const summary = `🍕 ${session.recipeName}: ${step.title}`;
    const descParts = [step.description];
    if (step.tempLabel) descParts.push(`Temperatur: ${step.tempLabel}`);
    descParts.push(
      `Ansatz: ${session.ballCount} × ${session.ballWeightG} g (${session.hydrationPct} % Hydration)`,
    );

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${uid}`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART:${formatIcsUtc(start)}`);
    lines.push(`DTEND:${formatIcsUtc(end)}`);
    lines.push(`SUMMARY:${escapeIcsText(summary)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`);

    if (step.reminderEnabled) {
      const lead = Math.max(0, session.reminderLeadMinutes);
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push(`TRIGGER:-PT${lead}M`);
      lines.push(`DESCRIPTION:${escapeIcsText(`${step.title} — ${session.recipeName}`)}`);
      lines.push('END:VALARM');
    }

    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function downloadSessionIcs(session: BakeSession): void {
  const ics = generateSessionIcs(session);
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = session.recipeName
    .toLowerCase()
    .replace(/[^a-z0-9äöüß]+/gi, '-')
    .replace(/^-|-$/g, '');
  a.href = url;
  a.download = `husopizza-${safeName || 'backplan'}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
