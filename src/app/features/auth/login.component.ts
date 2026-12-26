import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { LANDING_ROUTE } from '../../core/services/navigation.config';
import { ToastService } from '../../core/services/toast.service';
import { AppIconComponent, IconName } from '../../shared/components/app-icon/app-icon.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AppIconComponent],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly busy = signal<boolean>(false);
  protected readonly showPassword = signal<boolean>(false);
  protected readonly authError = signal<string | null>(null);

  protected readonly highlights: { icon: IconName; title: string; text: string }[] = [
    { icon: 'file-text', title: 'Booking to bilty in a minute', text: 'Rates come from the contract; the LR prints with e-way bill and GST details.' },
    { icon: 'navigation', title: 'Know where every vehicle is', text: 'Trips, advances, expenses, POD and document expiry in one place.' },
    { icon: 'wallet', title: 'Bill and collect on time', text: 'GST freight invoices, TDS, outstanding and trip-wise profit.' }
  ];

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]]
  });

  protected async submitLogin(): Promise<void> {
    if (this.busy()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { email, password } = this.form.getRawValue();
    this.authError.set(null);
    this.busy.set(true);
    const res = await this.auth.signIn(email, password);
    if (!res.ok) {
      this.busy.set(false);
      this.authError.set(res.error ?? 'Authentication failed.');
      return;
    }
    const user = this.auth.currentUser();
    this.toast.success(`Welcome, ${user?.fullName ?? 'User'}`, `Signed in as ${user?.role}.`);
    // The button stays busy while the company's data and roles are read.
    await this.router.navigateByUrl(LANDING_ROUTE);
    this.busy.set(false);
  }
}
