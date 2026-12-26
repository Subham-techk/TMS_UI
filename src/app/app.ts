import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ErpStore } from './core/erp/erp-store.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  protected readonly store = inject(ErpStore);
}
