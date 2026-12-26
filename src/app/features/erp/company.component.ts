import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ErpStore } from '../../core/erp/erp-store.service';
import { BUSINESS_TYPES, GST_MECHANISMS } from '../../core/erp/erp.lists';
import { CompanyProfile } from '../../core/erp/erp.models';
import { PATTERNS, STATES, gstinMismatch } from '../../core/erp/erp.util';
import { ToastService } from '../../core/services/toast.service';
import { AppIconComponent } from '../../shared/components/app-icon/app-icon.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { SearchableSelectComponent, SelectOption } from '../../shared/components/searchable-select/searchable-select.component';

const opts = (l: readonly string[]): SelectOption[] => l.map((v) => ({ value: v, label: v }));

@Component({
  selector: 'app-company',
  standalone: true,
  imports: [ReactiveFormsModule, AppIconComponent, PageHeaderComponent, SearchableSelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="page-stack" [formGroup]="form" (ngSubmit)="save()" novalidate>
      <app-page-header eyebrow="Administration" title="Company Profile" subtitle="These details print on every LR and freight invoice.">
        <button type="submit" class="btn btn-primary"><app-icon name="check" [size]="16" /> Save Changes</button>
      </app-page-header>
      @if (error()) { <div class="info-note" style="background:var(--danger-bg);border-color:var(--danger-border);color:var(--danger-text)" role="alert"><app-icon name="alert-triangle" [size]="15" /> {{ error() }}</div> }

      <section class="erp-card"><div class="erp-card-header"><div class="erp-card-title">Company</div></div>
        <div class="erp-card-body form-grid-3">
          <div class="form-field"><label class="form-label">Trade Name <span class="form-required">*</span></label><input class="form-control" formControlName="name" />@if (bad('name')) { <span class="form-error">Trade name is required.</span> }</div>
          <div class="form-field"><label class="form-label">Legal Name <span class="form-required">*</span></label><input class="form-control" formControlName="legalName" />@if (bad('legalName')) { <span class="form-error">Legal name is required.</span> }</div>
          <div class="form-field"><label class="form-label">Business Type</label><app-select formControlName="businessType" [options]="businessTypes" /></div>
          <div class="form-field"><label class="form-label">Email <span class="form-required">*</span></label><input type="email" class="form-control" formControlName="email" />@if (bad('email')) { <span class="form-error">Enter a valid email.</span> }</div>
          <div class="form-field"><label class="form-label">Mobile <span class="form-required">*</span></label><input class="form-control" formControlName="phone" maxlength="10" />@if (bad('phone')) { <span class="form-error">Enter a 10-digit mobile number.</span> }</div>
          <div class="form-field"><label class="form-label">Website</label><input class="form-control" formControlName="website" /></div>
        </div>
      </section>

      <section class="erp-card"><div class="erp-card-header"><div class="erp-card-title">Tax &amp; registered address</div></div>
        <div class="erp-card-body form-grid-3">
          <div class="form-field"><label class="form-label">GSTIN</label><input class="form-control" formControlName="gstin" maxlength="15" style="text-transform:uppercase" />@if (bad('gstin')) { <span class="form-error">GSTIN must be 15 characters, e.g. 27AAMCM4821K1Z5.</span> }</div>
          <div class="form-field"><label class="form-label">PAN <span class="form-required">*</span></label><input class="form-control" formControlName="pan" maxlength="10" style="text-transform:uppercase" />@if (bad('pan')) { <span class="form-error">PAN must look like AAMCM4821K.</span> }</div>
          <div class="form-field"><label class="form-label">CIN</label><input class="form-control" formControlName="cin" /></div>
          <div class="form-field"><label class="form-label">Transporter ID (for e-way bill)</label><input class="form-control" formControlName="transporterId" /><span class="form-hint">Usually the same as your GSTIN.</span></div>
          <div class="form-field"><label class="form-label">Default GST on Freight</label><app-select formControlName="gstMechanism" [options]="mechanisms" /><span class="form-hint">Applied to new customers. Can be changed per customer.</span></div>
          <div class="form-field"><label class="form-label">State <span class="form-required">*</span></label><app-select formControlName="state" [options]="states" /></div>
          <div class="form-field form-field-full"><label class="form-label">Address <span class="form-required">*</span></label><textarea class="form-control" rows="2" formControlName="address"></textarea></div>
          <div class="form-field"><label class="form-label">City <span class="form-required">*</span></label><input class="form-control" formControlName="city" /></div>
          <div class="form-field"><label class="form-label">PIN Code <span class="form-required">*</span></label><input class="form-control" formControlName="pincode" maxlength="6" />@if (bad('pincode')) { <span class="form-error">Enter a 6-digit PIN code.</span> }</div>
        </div>
      </section>

      <section class="erp-card"><div class="erp-card-header"><div><div class="erp-card-title">Bank account</div><div class="erp-card-subtitle">Printed on invoices so customers know where to pay.</div></div></div>
        <div class="erp-card-body form-grid-3">
          <div class="form-field"><label class="form-label">Bank Name</label><input class="form-control" formControlName="bankName" /></div>
          <div class="form-field"><label class="form-label">Account Name</label><input class="form-control" formControlName="accountName" /></div>
          <div class="form-field"><label class="form-label">Account No.</label><input class="form-control" formControlName="accountNo" />@if (bad('accountNo')) { <span class="form-error">Account number must be 9 to 18 digits.</span> }</div>
          <div class="form-field"><label class="form-label">IFSC</label><input class="form-control" formControlName="ifsc" maxlength="11" style="text-transform:uppercase" />@if (bad('ifsc')) { <span class="form-error">IFSC must look like HDFC0001234.</span> }</div>
          <div class="form-field"><label class="form-label">Branch</label><input class="form-control" formControlName="bankBranch" /></div>
        </div>
      </section>

      <section class="erp-card"><div class="erp-card-header"><div><div class="erp-card-title">Numbering, alerts &amp; terms</div><div class="erp-card-subtitle">Numbers run as PREFIX/financial year/serial, for example LR/26-27/0001.</div></div></div>
        <div class="erp-card-body form-grid-3">
          <div class="form-field"><label class="form-label">LR Prefix <span class="form-required">*</span></label><input class="form-control" formControlName="lrPrefix" maxlength="6" /></div>
          <div class="form-field"><label class="form-label">Trip Prefix <span class="form-required">*</span></label><input class="form-control" formControlName="tripPrefix" maxlength="6" /></div>
          <div class="form-field"><label class="form-label">Invoice Prefix <span class="form-required">*</span></label><input class="form-control" formControlName="invoicePrefix" maxlength="6" /></div>
          <div class="form-field"><label class="form-label">Alert Before Expiry (days)</label><input type="number" class="form-control" formControlName="alertDays" />@if (bad('alertDays')) { <span class="form-error">Enter 1 to 180 days.</span> }</div>
          <div class="form-field form-field-full"><label class="form-label">Terms Printed on LR</label><textarea class="form-control" rows="2" formControlName="lrTerms"></textarea></div>
          <div class="form-field form-field-full"><label class="form-label">Terms Printed on Invoice</label><textarea class="form-control" rows="2" formControlName="invoiceTerms"></textarea></div>
        </div>
      </section>

      <section class="erp-card"><div class="erp-card-header"><div><div class="erp-card-title">Data</div><div class="erp-card-subtitle">All data is saved on the server. This downloads a copy of what is loaded on this screen.</div></div></div>
        <div class="erp-card-body" style="display:flex;gap:10px;flex-wrap:wrap">
          <button type="button" class="btn btn-secondary" (click)="backup()"><app-icon name="download" [size]="15" /> Download Data (JSON)</button>
        </div>
      </section>
    </form>
  `
})
export class CompanyComponent {
  protected readonly store = inject(ErpStore);
  private readonly toast = inject(ToastService);
  protected readonly businessTypes = opts(BUSINESS_TYPES);
  protected readonly mechanisms = opts(GST_MECHANISMS);
  protected readonly states = opts(STATES);
  protected readonly error = signal<string | null>(null);
  private readonly c = this.store.company();
  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: [this.c.name, Validators.required], legalName: [this.c.legalName, Validators.required], businessType: [this.c.businessType], email: [this.c.email, [Validators.required, Validators.email]],
    phone: [this.c.phone, [Validators.required, Validators.pattern(PATTERNS.mobile)]], website: [this.c.website], gstin: [this.c.gstin, Validators.pattern(PATTERNS.gstin)], pan: [this.c.pan, [Validators.required, Validators.pattern(PATTERNS.pan)]],
    cin: [this.c.cin], transporterId: [this.c.transporterId], address: [this.c.address, Validators.required], city: [this.c.city, Validators.required], state: [this.c.state, Validators.required], pincode: [this.c.pincode, [Validators.required, Validators.pattern(PATTERNS.pincode)]],
    bankName: [this.c.bankName], accountName: [this.c.accountName], accountNo: [this.c.accountNo, Validators.pattern(/^\d{9,18}$/)], ifsc: [this.c.ifsc, Validators.pattern(PATTERNS.ifsc)], bankBranch: [this.c.bankBranch],
    gstMechanism: [this.c.gstMechanism], lrPrefix: [this.c.lrPrefix, Validators.required], tripPrefix: [this.c.tripPrefix, Validators.required], invoicePrefix: [this.c.invoicePrefix, Validators.required],
    alertDays: [this.c.alertDays, [Validators.min(1), Validators.max(180)]], lrTerms: [this.c.lrTerms], invoiceTerms: [this.c.invoiceTerms]
  });
  protected bad(n: string): boolean { const c = this.form.get(n); return !!c && c.touched && c.invalid; }

  protected save(): void {
    this.error.set(null);
    const up = (s: string) => s.toUpperCase().trim();
    this.form.patchValue({ gstin: up(this.form.controls.gstin.value), pan: up(this.form.controls.pan.value), ifsc: up(this.form.controls.ifsc.value), lrPrefix: up(this.form.controls.lrPrefix.value), tripPrefix: up(this.form.controls.tripPrefix.value), invoicePrefix: up(this.form.controls.invoicePrefix.value) });
    if (this.form.invalid) { this.form.markAllAsTouched(); this.error.set('Please correct the highlighted fields.'); return; }
    const v = this.form.getRawValue() as CompanyProfile;
    const mismatch = gstinMismatch(v.gstin, v.state, v.pan);
    if (mismatch) { this.error.set(mismatch); return; }
    this.store.saveCompany(v);
    this.toast.success('Company profile saved');
  }
  protected backup(): void {
    const url = URL.createObjectURL(new Blob([JSON.stringify(this.store.data(), null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = 'tms-backup.json'; a.click(); URL.revokeObjectURL(url);
  }
}
