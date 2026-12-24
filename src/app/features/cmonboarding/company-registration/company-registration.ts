import { Component, inject } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AppIconComponent } from '../../../shared/components/app-icon/app-icon.component';
import {
  SearchableSelectComponent,
  SelectOption
} from '../../../shared/components/searchable-select/searchable-select.component';

const toOptions = (values: string[]): SelectOption[] => values.map((v) => ({ value: v, label: v }));

@Component({
  selector: 'app-company-registration',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, AppIconComponent, SearchableSelectComponent],
  templateUrl: './company-registration.html',
  styleUrl: './company-registration.scss'
})
export class CompanyRegistration {
  private readonly fb = inject(FormBuilder);

  protected readonly businessTypeOptions = toOptions([
    'Transport',
    'Logistics',
    'Manufacturing',
    'Trading',
    'Other'
  ]);

  protected readonly countryOptions = toOptions(['India']);

  protected readonly stateOptions = toOptions([
    'Andhra Pradesh',
    'Arunachal Pradesh',
    'Assam',
    'Bihar',
    'Chhattisgarh',
    'Goa',
    'Gujarat',
    'Haryana',
    'Himachal Pradesh',
    'Jharkhand',
    'Karnataka',
    'Kerala',
    'Madhya Pradesh',
    'Maharashtra',
    'Manipur',
    'Meghalaya',
    'Mizoram',
    'Nagaland',
    'Odisha',
    'Punjab',
    'Rajasthan',
    'Sikkim',
    'Tamil Nadu',
    'Telangana',
    'Tripura',
    'Uttar Pradesh',
    'Uttarakhand',
    'West Bengal',
    'Andaman and Nicobar Islands',
    'Chandigarh',
    'Dadra and Nagar Haveli and Daman and Diu',
    'Delhi',
    'Jammu and Kashmir',
    'Ladakh',
    'Lakshadweep',
    'Puducherry'
  ]);

  companyForm: FormGroup = this.fb.group(
    {
      // Company Details
      companyName: ['', Validators.required],
      businessType: ['', Validators.required],
      companyEmail: ['', [Validators.required, Validators.email]],
      contactNumber: ['', [Validators.required, Validators.pattern(/^[6-9]\d{9}$/)]],
      gstNumber: [''],
      panNumber: [''],

      // Address Details
      address: ['', Validators.required],
      country: ['India', Validators.required],
      state: ['', Validators.required],
      city: ['', Validators.required],
      pinCode: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],

      // Admin Details
      adminName: ['', Validators.required],
      adminEmail: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', Validators.required],

      terms: [false, Validators.requiredTrue]
    },
    { validators: this.passwordMatchValidator }
  );

  // Password Match Validation
  passwordMatchValidator(control: AbstractControl): ValidationErrors | null {
    const password = control.get('password')?.value;
    const confirmPassword = control.get('confirmPassword')?.value;

    if (password && confirmPassword && password !== confirmPassword) {
      return { passwordMismatch: true };
    }

    return null;
  }

  /** True once the user has touched a control that is still invalid. */
  protected showError(name: string): boolean {
    const control = this.companyForm.get(name);
    return !!control && control.touched && control.invalid;
  }

  // Submit Form
  onSubmit(): void {
    if (this.companyForm.invalid) {
      this.companyForm.markAllAsTouched();
      return;
    }

    console.log('Company Registration Data:');
    console.log(this.companyForm.value);
  }
}
