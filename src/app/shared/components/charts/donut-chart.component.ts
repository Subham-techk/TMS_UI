import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

@Component({
  selector: 'app-donut-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="donut-layout">
      <div class="donut-ring">
        <svg viewBox="0 0 160 160" class="donut-svg">
          <circle cx="80" cy="80" r="56" fill="none" stroke="#f0eee8" stroke-width="18" />
          @for (seg of segments(); track seg.label; let idx = $index) {
            <circle
              cx="80"
              cy="80"
              r="56"
              fill="none"
              [attr.stroke]="seg.color"
              [attr.stroke-width]="hovered() === idx ? 21 : 18"
              [attr.stroke-dasharray]="seg.dashArray"
              [attr.stroke-dashoffset]="seg.dashOffset"
              transform="rotate(-90 80 80)"
              class="donut-segment"
              (mouseenter)="hovered.set(idx)"
              (mouseleave)="hovered.set(null)"
            />
          }
        </svg>
        <div class="donut-center">
          <div class="center-value tabular-nums">
            {{ hoveredSlice() ? hoveredSlice()!.value : total() }}
          </div>
          <div class="center-label">
            {{ hoveredSlice() ? hoveredSlice()!.label : centerLabel() }}
          </div>
        </div>
      </div>

      <div class="donut-legend">
        @for (seg of segments(); track seg.label; let idx = $index) {
          <div
            class="legend-row"
            [class.highlighted]="hovered() === idx"
            (mouseenter)="hovered.set(idx)"
            (mouseleave)="hovered.set(null)"
          >
            <span class="legend-left">
              <span class="legend-dot" [style.background]="seg.color"></span>
              <span class="legend-name">{{ seg.label }}</span>
            </span>
            <span class="legend-val tabular-nums">
              {{ valuePrefix() }}{{ seg.value.toLocaleString('en-IN') }} ({{ seg.pct }}%)
            </span>
          </div>
        }
      </div>
    </div>
  `,
  styles: [
    `
      .donut-layout {
        display: flex;
        align-items: center;
        gap: 20px;
        flex-wrap: wrap;
      }
      .donut-ring {
        position: relative;
        width: 156px;
        height: 156px;
        flex-shrink: 0;
      }
      .donut-svg {
        width: 100%;
        height: 100%;
      }
      .donut-segment {
        transition: stroke-width 200ms ease;
        cursor: pointer;
      }
      .donut-center {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        pointer-events: none;
        text-align: center;
        padding: 18px;
      }
      .center-value {
        font-size: 20px;
        font-weight: 700;
        color: var(--text-primary);
        line-height: 1.1;
      }
      .center-label {
        margin-top: 3px;
        font-size: 11px;
        color: var(--text-muted);
      }
      .donut-legend {
        flex: 1;
        min-width: 170px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .legend-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 5px 8px;
        border-radius: var(--radius-sm);
        cursor: pointer;
        transition: background-color var(--transition-fast);
      }
      .legend-row.highlighted,
      .legend-row:hover {
        background: var(--bg-subtle);
      }
      .legend-left {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .legend-dot {
        width: 9px;
        height: 9px;
        border-radius: 50%;
        flex-shrink: 0;
      }
      .legend-name {
        font-size: 12.5px;
        color: var(--text-secondary);
      }
      .legend-val {
        font-size: 12.5px;
        font-weight: 600;
        color: var(--text-primary);
      }
    `
  ]
})
export class DonutChartComponent {
  readonly slices = input.required<DonutSlice[]>();
  readonly centerLabel = input<string>('Total');
  readonly valuePrefix = input<string>('');

  protected readonly hovered = signal<number | null>(null);

  protected readonly total = computed(() =>
    this.slices().reduce((sum, s) => sum + s.value, 0)
  );

  protected readonly hoveredSlice = computed(() => {
    const idx = this.hovered();
    return idx !== null ? this.slices()[idx] : undefined;
  });

  protected readonly segments = computed(() => {
    const circumference = 2 * Math.PI * 56;
    const sum = this.total() || 1;
    let offset = 0;

    return this.slices().map((slice) => {
      const len = (slice.value / sum) * circumference;
      const pct = Math.round((slice.value / sum) * 100);
      const seg = {
        ...slice,
        pct,
        dashArray: `${len} ${circumference - len}`,
        dashOffset: -offset
      };
      offset += len;
      return seg;
    });
  });
}
