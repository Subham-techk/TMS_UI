import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

export interface BarDatum {
  label: string;
  value: number;
  secondaryValue?: number;
}

@Component({
  selector: 'app-bar-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="bar-chart-wrap">
      <svg [attr.viewBox]="'0 0 ' + width + ' ' + height" class="bar-svg">
        @for (tick of yTicks(); track tick.y) {
          <line
            [attr.x1]="padLeft"
            [attr.x2]="width - padRight"
            [attr.y1]="tick.y"
            [attr.y2]="tick.y"
            stroke="#eef2f6"
            stroke-width="1"
          />
          <text [attr.x]="padLeft - 8" [attr.y]="tick.y + 4" text-anchor="end" class="axis-text tabular-nums">
            {{ short(tick.value) }}
          </text>
        }

        @for (item of bars(); track item.label; let idx = $index) {
          <g
            class="bar-group"
            (mouseenter)="hoveredIdx.set(idx)"
            (mouseleave)="hoveredIdx.set(null)"
          >
            <rect
              [attr.x]="item.x"
              [attr.y]="item.y"
              [attr.width]="item.barW"
              [attr.height]="item.h"
              rx="4"
              [attr.fill]="hoveredIdx() === idx ? '#128277' : '#45a99f'"
              class="bar-rect"
            />
            @if (item.secondaryY !== undefined && item.secondaryH !== undefined) {
              <rect
                [attr.x]="item.x + item.barW + 4"
                [attr.y]="item.secondaryY"
                [attr.width]="item.barW"
                [attr.height]="item.secondaryH"
                rx="4"
                [attr.fill]="hoveredIdx() === idx ? '#8a8d8c' : '#d2cfc5'"
                class="bar-rect"
              />
            }
            <text
              [attr.x]="item.centerX"
              [attr.y]="height - 8"
              text-anchor="middle"
              class="axis-text"
            >
              {{ item.label }}
            </text>
          </g>
        }
      </svg>

      @if (hoveredIdx() !== null && bars()[hoveredIdx()!]; as active) {
        <div class="bar-tooltip" [style.left.%]="(active.centerX / width) * 100">
          <div class="tip-label">{{ active.label }}</div>
          <div class="tip-val tabular-nums">
            {{ primaryLabel() }}: <strong>{{ prefix() }}{{ active.value.toLocaleString('en-IN') }}{{ suffix() }}</strong>
          </div>
          @if (active.secondaryValue !== undefined) {
            <div class="tip-val tabular-nums">
              {{ secondaryLabel() }}: <strong>{{ prefix() }}{{ active.secondaryValue.toLocaleString('en-IN') }}{{ suffix() }}</strong>
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [
    `
      .bar-chart-wrap {
        position: relative;
        width: 100%;
        height: 220px;
      }
      .bar-svg {
        width: 100%;
        height: 100%;
      }
      .axis-text {
        font-size: 11px;
        fill: #6b727b;
      }
      .bar-rect {
        transition: fill 200ms ease;
        cursor: pointer;
      }
      .bar-tooltip {
        position: absolute;
        top: 4px;
        transform: translateX(-50%);
        background: var(--bg-surface);
        border: 1px solid var(--border-color);
        border-radius: var(--radius-md);
        padding: 6px 10px;
        box-shadow: var(--shadow-md);
        pointer-events: none;
        white-space: nowrap;
        z-index: 4;
      }
      .tip-label {
        font-size: 11.5px;
        font-weight: 600;
        color: var(--text-primary);
      }
      .tip-val {
        font-size: 12px;
        color: var(--text-secondary);
      }
    `
  ]
})
export class BarChartComponent {
  readonly data = input.required<BarDatum[]>();
  readonly primaryLabel = input<string>('Value');
  readonly secondaryLabel = input<string>('Target');
  readonly prefix = input<string>('');
  readonly suffix = input<string>('');

  protected readonly width = 520;
  protected readonly height = 220;
  protected readonly padTop = 16;
  protected readonly padRight = 14;
  protected readonly padBottom = 28;
  protected readonly padLeft = 52;

  protected readonly hoveredIdx = signal<number | null>(null);

  protected readonly maxVal = computed(() => {
    const vals = this.data().flatMap((d) =>
      d.secondaryValue !== undefined ? [d.value, d.secondaryValue] : [d.value]
    );
    const max = Math.max(...vals, 10);
    return Math.ceil(max * 1.15);
  });

  protected readonly yTicks = computed(() => {
    const max = this.maxVal();
    const plotH = this.height - this.padTop - this.padBottom;
    return [0, 0.5, 1].map((r) => ({
      value: Math.round(max * (1 - r)),
      y: this.padTop + plotH * r
    }));
  });

  /** Axis labels in thousands, lakhs or crores so large rupee values stay readable. */
  protected short(v: number): string {
    const n = v >= 1e7 ? `${+(v / 1e7).toFixed(1)}Cr` : v >= 1e5 ? `${+(v / 1e5).toFixed(1)}L` : v >= 1e3 ? `${+(v / 1e3).toFixed(1)}K` : `${v}`;
    return `${this.prefix()}${n}${this.suffix()}`;
  }

  protected readonly bars = computed(() => {
    const items = this.data();
    const plotW = this.width - this.padLeft - this.padRight;
    const plotH = this.height - this.padTop - this.padBottom;
    const max = this.maxVal() || 1;
    const slotW = plotW / Math.max(1, items.length);
    const hasSecondary = items.some((i) => i.secondaryValue !== undefined);
    const barW = hasSecondary ? Math.min(18, slotW * 0.28) : Math.min(28, slotW * 0.48);

    return items.map((d, i) => {
      const centerX = this.padLeft + slotW * i + slotW / 2;
      const groupW = hasSecondary ? barW * 2 + 4 : barW;
      const x = centerX - groupW / 2;
      const h = Math.max(2, (d.value / max) * plotH);
      const y = this.padTop + plotH - h;
      const secondaryH =
        d.secondaryValue !== undefined ? Math.max(2, (d.secondaryValue / max) * plotH) : undefined;
      const secondaryY = secondaryH !== undefined ? this.padTop + plotH - secondaryH : undefined;
      return { ...d, x, y, barW, h, centerX, secondaryH, secondaryY };
    });
  });
}
