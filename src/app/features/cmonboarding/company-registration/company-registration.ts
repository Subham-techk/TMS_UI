import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { BUSINESS_TYPES } from '../../../core/erp/erp.lists';
import { DEFAULT_INVOICE_TERMS, DEFAULT_LR_TERMS } from '../../../core/erp/erp.seed';
import { PATTERNS, STATES, gstinMismatch } from '../../../core/erp/erp.util';
import { AuthService } from '../../../core/services/auth.service';
import { LANDING_ROUTE } from '../../../core/services/navigation.config';
import { ToastService } from '../../../core/services/toast.service';
import { AppIconComponent, IconName } from '../../../shared/components/app-icon/app-icon.component';
import { SearchableSelectComponent, SelectOption } from '../../../shared/components/searchable-select/searchable-select.component';

const toOptions = (values: readonly string[]): SelectOption[] => values.map((v) => ({ value: v, label: v }));

/** Three-step company sign-up: company, tax and address, then the admin login. */
@Component({
  selector: 'app-company-registration',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AppIconComponent, SearchableSelectComponent],
  templateUrl: './company-registration.html',
  styleUrl: './company-registration.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CompanyRegistration {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly steps: { title: string; text: string; icon: IconName }[] = [
    { title: 'Company', text: 'Name and contact', icon: 'building' },
    { title: 'Tax & Address', text: 'GST, PAN, office', icon: 'map-pin' },
    { title: 'Admin Login', text: 'Your account', icon: 'user' }
  ];
  protected readonly flow = ['Register company', 'Add masters', 'Booking', 'LR / Bilty', 'Dispatch', 'POD', 'Invoice', 'Payment'];
  protected readonly step = signal(0);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly businessTypeOptions = toOptions(BUSINESS_TYPES);
  protected readonly stateOptions = toOptions(STATES);
  protected readonly gstOptions: SelectOption[] = [{ value: 'yes', label: 'Yes, we have a GSTIN' }, { value: 'no', label: 'No, not registered under GST' }];

  protected readonly company = this.fb.nonNullable.group({
    companyName: ['', [Validators.required, Validators.minLength(3)]], legalName: [''], businessType: ['', Validators.required],
    companyEmail: ['', [Validators.required, Validators.email]], contactNumber: ['', [Validators.required, Validators.pattern(PATTERNS.mobile)]]
  });
  protected readonly tax = this.fb.nonNullable.group({
    gstRegistered: ['yes'], gstNumber: ['', Validators.pattern(PATTERNS.gstin)], panNumber: ['', [Validators.required, Validators.pattern(PATTERNS.pan)]],
    address: ['', Validators.required], state: ['', Validators.required], city: ['', Validators.required], pinCode: ['', [Validators.required, Validators.pattern(PATTERNS.pincode)]]
  });
  protected readonly admin = this.fb.nonNullable.group({
    adminName: ['', Validators.required], adminEmail: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.pattern(/^(?=.*[A-Za-z])(?=.*\d).+$/)]], confirmPassword: ['', Validators.required],
    terms: [false, Validators.requiredTrue]
  });
  private readonly groups: FormGroup[] = [this.company, this.tax, this.admin];

  protected bad(i: number, name: string): boolean { const c = this.groups[i].get(name); return !!c && c.touched && c.invalid; }
  protected upper(group: 'tax', name: 'gstNumber' | 'panNumber', e: Event): void { this[group].controls[name].setValue((e.target as HTMLInputElement).value.toUpperCase().replace(/\s/g, '')); }

  /** Checks the current step and returns a message when it cannot be left. */
  private check(i: number): string | null {
    const g = this.groups[i];
    if (g.invalid) { g.markAllAsTouched(); return 'Please correct the highlighted fields.'; }
    if (i === 1) {
      const t = this.tax.getRawValue();
      if (t.gstRegistered === 'yes' && !t.gstNumber) return 'Enter your GSTIN, or choose "not registered under GST".';
      return t.gstRegistered === 'yes' ? gstinMismatch(t.gstNumber, t.state, t.panNumber) : null;
    }
    if (i === 2 && this.admin.controls.password.value !== this.admin.controls.confirmPassword.value) return 'Password and confirm password do not match.';
    return null;
  }

  protected next(): void { const e = this.check(this.step()); this.error.set(e); if (!e) this.step.update((s) => s + 1); }
  protected back(): void { this.error.set(null); this.step.update((s) => Math.max(0, s - 1)); }
  protected goTo(i: number): void { if (i < this.step()) { this.error.set(null); this.step.set(i); } }

  protected async submit(): Promise<void> {
    const e = this.check(2);
    this.error.set(e);
    if (e || this.busy()) return;
    this.busy.set(true);
    const c = this.company.getRawValue(), t = this.tax.getRawValue(), a = this.admin.getRawValue();
    const gstin = t.gstRegistered === 'yes' ? t.gstNumber : '';
    const res = await this.auth.register({
      company: {
        name: c.companyName.trim(), legalName: (c.legalName || c.companyName).trim(), businessType: c.businessType, email: c.companyEmail.trim(), phone: c.contactNumber, website: '',
        gstin, pan: t.panNumber, cin: '', transporterId: gstin, address: t.address.trim(), city: t.city.trim(), state: t.state, pincode: t.pinCode,
        bankName: '', accountName: (c.legalName || c.companyName).trim(), accountNo: '', ifsc: '', bankBranch: '', gstMechanism: 'RCM 5%', lrPrefix: 'LR', tripPrefix: 'TRP', invoicePrefix: 'INV', alertDays: 30,
        lrTerms: DEFAULT_LR_TERMS, invoiceTerms: DEFAULT_INVOICE_TERMS
      },
      admin: { name: a.adminName.trim(), email: a.adminEmail.trim().toLowerCase(), phone: c.contactNumber, password: a.password }
    });
    this.busy.set(false);
    if (!res.ok) { this.error.set(res.error ?? 'Registration failed.'); return; }
    this.toast.success(`Welcome, ${a.adminName.split(' ')[0]}`, `${c.companyName} is registered. Follow the setup steps on the dashboard.`);
    this.router.navigateByUrl(LANDING_ROUTE);
  }
}
