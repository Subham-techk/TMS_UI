import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type BadgeTone = 'success' | 'info' | 'warning' | 'danger' | 'neutral';

const TONE_BY_STATUS: Record<string, BadgeTone> = {
  available: 'success',
  active: 'success',
  delivered: 'success',
  completed: 'success',
  paid: 'success',
  cleared: 'success',
  income: 'success',
  'on trip': 'info',
  'in transit': 'info',
  assigned: 'info',
  'in progress': 'info',
  sent: 'info',
  express: 'info',
  maintenance: 'warning',
  pending: 'warning',
  scheduled: 'warning',
  partial: 'warning',
  'on hold': 'warning',
  seasonal: 'warning',
  priority: 'warning',
  'off duty': 'neutral',
  'on leave': 'neutral',
  draft: 'neutral',
  inactive: 'neutral',
  standard: 'neutral',
  'out of service': 'danger',
  overdue: 'danger',
  cancelled: 'danger',
  expense: 'danger',
  confirmed: 'info',
  'lr created': 'info',
  dispatched: 'info',
  booked: 'neutral',
  loaded: 'warning',
  'pod received': 'success',
  billed: 'success',
  planned: 'warning',
  reached: 'info',
  settled: 'success',
  unpaid: 'warning',
  accepted: 'success',
  rejected: 'danger',
  converted: 'success',
  'in use': 'info',
  'in stock': 'success',
  retreading: 'warning',
  scrapped: 'neutral',
  ok: 'success',
  shortage: 'danger',
  damage: 'danger',
  in: 'success',
  out: 'danger',
  own: 'info',
  market: 'warning'
};

@Component({
  selector: 'app-status-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="status-pill" [class]="'tone-' + resolvedTone()">
      <span class="status-dot"></span>
      <span>{{ label() }}</span>
    </span>
  `,
  styles: [
    `
      .status-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 24px;
        padding: 0 9px;
        border-radius: var(--radius-full);
        border: 1px solid transparent;
        font-size: 12px;
        font-weight: 500;
        white-space: nowrap;
        line-height: 1;
      }
      .status-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background-color: currentColor;
        opacity: 0.85;
      }
      .tone-success {
        background: var(--success-bg);
        border-color: var(--success-border);
        color: var(--success-text);
      }
      .tone-info {
        background: var(--info-bg);
        border-color: var(--info-border);
        color: var(--info-text);
      }
      .tone-warning {
        background: var(--warning-bg);
        border-color: var(--warning-border);
        color: var(--warning-text);
      }
      .tone-danger {
        background: var(--danger-bg);
        border-color: var(--danger-border);
        color: var(--danger-text);
      }
      .tone-neutral {
        background: var(--neutral-bg);
        border-color: var(--neutral-border);
        color: var(--neutral-text);
      }
    `
  ]
})
export class StatusBadgeComponent {
  readonly label = input.required<string>();
  readonly tone = input<BadgeTone | undefined>(undefined);

  protected readonly resolvedTone = computed<BadgeTone>(() => {
    const explicit = this.tone();
    if (explicit) return explicit;
    return TONE_BY_STATUS[this.label().trim().toLowerCase()] ?? 'neutral';
  });
}
