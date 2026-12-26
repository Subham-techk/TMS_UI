import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

export interface SeriesPoint {
  label: string;
  primary: number;
  secondary?: number;
}

@Component({
  selector: 'app-area-line-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="chart-wrapper">
      <svg [attr.viewBox]="'0 0 ' + width + ' ' + height" class="chart-svg" preserveAspectRatio="none">
        <defs>
          <linearGradient [attr.id]="gradId" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#1f978b" stop-opacity="0.18" />
            <stop offset="100%" stop-color="#1f978b" stop-opacity="0.01" />
          </linearGradient>
        </defs>

        <!-- Horizontal grid lines -->
        @for (tick of yTicks(); track tick.y) {
          <line
            [attr.x1]="padLeft"
            [attr.x2]="width - padRight"
            [attr.y1]="tick.y"
            [attr.y2]="tick.y"
            stroke="#eef2f6"
            stroke-width="1"
          />
          <text
            [attr.x]="padLeft - 8"
            [attr.y]="tick.y + 4"
            text-anchor="end"
            class="axis-label tabular-nums"
          >
            {{ formatShort(tick.value) }}
          </text>
        }

        <!-- Area fill -->
        @if (primaryAreaPath()) {
          <path [attr.d]="primaryAreaPath()" [attr.fill]="'url(#' + gradId + ')'" />
        }

        <!-- Secondary line (Expenses) -->
        @if (secondaryLinePath()) {
          <path
            [attr.d]="secondaryLinePath()"
            fill="none"
            stroke="#a9aaa6"
            stroke-width="2"
            stroke-dasharray="4 4"
            stroke-linecap="round"
          />
        }

        <!-- Primary line (Revenue) -->
        @if (primaryLinePath()) {
          <path
            [attr.d]="primaryLinePath()"
            fill="none"
            stroke="#128277"
            stroke-width="2.5"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        }

        <!-- Hover vertical guide -->
        @if (hoveredIndex() !== null && coords()[hoveredIndex()!]; as activePt) {
          <line
            [attr.x1]="activePt.x"
            [attr.x2]="activePt.x"
            [attr.y1]="padTop"
            [attr.y2]="height - padBottom"
            stroke="#aedcd5"
            stroke-width="1.5"
          />
          @if (activePt.sy !== undefined) {
            <circle [attr.cx]="activePt.x" [attr.cy]="activePt.sy" r="4.5" fill="#ffffff" stroke="#6b727b" stroke-width="2" />
          }
          <circle [attr.cx]="activePt.x" [attr.cy]="activePt.py" r="5" fill="#ffffff" stroke="#128277" stroke-width="2.5" />
        }

        <!-- X-axis labels and invisible hover columns -->
        @for (pt of coords(); track pt.label; let idx = $index) {
          <text
            [attr.x]="pt.x"
            [attr.y]="height - 8"
            text-anchor="middle"
            class="axis-label"
          >
            {{ pt.label }}
          </text>
          <rect
            [attr.x]="pt.x - hitBandWidth() / 2"
            [attr.y]="padTop"
            [attr.width]="hitBandWidth()"
            [attr.height]="height - padTop - padBottom"
            fill="transparent"
            class="hover-band"
            (mouseenter)="hoveredIndex.set(idx)"
            (mouseleave)="hoveredIndex.set(null)"
          />
        }
      </svg>

      @if (hoveredIndex() !== null && coords()[hoveredIndex()!]; as tip) {
        <div
          class="chart-tooltip"
          [style.left.%]="(tip.x / width) * 100"
        >
          <div class="tip-title">{{ tip.label }}</div>
          <div class="tip-row">
            <span class="dot primary"></span>
            <span>{{ primaryLabel() }}:</span>
            <strong class="tabular-nums">{{ prefix() }}{{ tip.primary.toLocaleString('en-IN') }}</strong>
          </div>
          @if (tip.secondary !== undefined) {
            <div class="tip-row">
              <span class="dot secondary"></span>
              <span>{{ secondaryLabel() }}:</span>
              <strong class="tabular-nums">{{ prefix() }}{{ tip.secondary.toLocaleString('en-IN') }}</strong>
            </div>
          }
        </div>
      }
    </div>
  `,
  styles: [
    `
      .chart-wrapper {
        position: relative;
        width: 100%;
        height: 240px;
      }
      .chart-svg {
        width: 100%;
        height: 100%;
        overflow: visible;
      }
      .axis-label {
        font-size: 11px;
        fill: #6b727b;
      }
      .hover-band {
        cursor: crosshair;
      }
      .chart-tooltip {
        position: absolute;
        top: 8px;
        transform: translateX(-50%);
        background: var(--bg-surface);
        border: 1px solid var(--border-color);
        border-radius: var(--radius-md);
        padding: 8px 12px;
        box-shadow: var(--shadow-md);
        pointer-events: none;
        z-index: 5;
        white-space: nowrap;
      }
      .tip-title {
        font-size: 11.5px;
        font-weight: 600;
        color: var(--text-primary);
        margin-bottom: 4px;
      }
      .tip-row {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 12px;
        color: var(--text-secondary);
        line-height: 1.45;
      }
      .dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
      }
      .dot.primary {
        background: #128277;
      }
      .dot.secondary {
        background: #a9aaa6;
      }
    `
  ]
})
export class AreaLineChartComponent {
  readonly data = input.required<SeriesPoint[]>();
  readonly primaryLabel = input<string>('Revenue');
  readonly secondaryLabel = input<string>('Expenses');
  readonly prefix = input<string>('$');

  protected readonly width = 640;
  protected readonly height = 240;
  protected readonly padTop = 18;
  protected readonly padRight = 24;
  protected readonly padBottom = 30;
  protected readonly padLeft = 48;
  protected readonly gradId = `areaGrad_${Math.random().toString(36).slice(2, 8)}`;

  protected readonly hoveredIndex = signal<number | null>(null);

  protected readonly maxValue = computed(() => {
    const values = this.data().flatMap((d) =>
      d.secondary !== undefined ? [d.primary, d.secondary] : [d.primary]
    );
    const max = Math.max(...values, 10);
    return Math.ceil((max * 1.15) / 100) * 100 || max * 1.15;
  });

  protected readonly yTicks = computed(() => {
    const max = this.maxValue();
    const plotH = this.height - this.padTop - this.padBottom;
    return [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
      value: Math.round(max * (1 - ratio)),
      y: this.padTop + plotH * ratio
    }));
  });

  protected readonly coords = computed(() => {
    const items = this.data();
    const n = items.length;
    const plotW = this.width - this.padLeft - this.padRight;
    const plotH = this.height - this.padTop - this.padBottom;
    const max = this.maxValue() || 1;
    return items.map((d, i) => {
      const x = n <= 1 ? this.padLeft + plotW / 2 : this.padLeft + (i / (n - 1)) * plotW;
      const py = this.padTop + plotH * (1 - d.primary / max);
      const sy = d.secondary !== undefined ? this.padTop + plotH * (1 - d.secondary / max) : undefined;
      return { ...d, x, py, sy };
    });
  });

  protected readonly hitBandWidth = computed(() => {
    const n = Math.max(1, this.data().length);
    return (this.width - this.padLeft - this.padRight) / n;
  });

  protected readonly primaryLinePath = computed(() => {
    const pts = this.coords();
    if (!pts.length) return '';
    return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.py.toFixed(1)}`).join(' ');
  });

  protected readonly secondaryLinePath = computed(() => {
    const pts = this.coords().filter((p) => p.sy !== undefined);
    if (!pts.length) return '';
    return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.sy!.toFixed(1)}`).join(' ');
  });

  protected readonly primaryAreaPath = computed(() => {
    const pts = this.coords();
    if (!pts.length) return '';
    const base = this.height - this.padBottom;
    const line = this.primaryLinePath();
    return `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${base} L ${pts[0].x.toFixed(1)} ${base} Z`;
  });

  protected formatShort(val: number): string {
    if (val >= 100000) {
      return `${this.prefix()}${(val / 100000).toFixed(val % 100000 === 0 ? 0 : 1)}L`;
    }
    if (val >= 100000) {
      return `${this.prefix()}${(val / 100000).toFixed(val % 100000 === 0 ? 0 : 1)}L`;
    }
    if (val >= 1000) {
      return `${this.prefix()}${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k`;
    }
    return `${this.prefix()}${val}`;
  }
}
