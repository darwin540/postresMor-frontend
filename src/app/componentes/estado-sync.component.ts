import { Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { IonChip, IonIcon, IonLabel, IonSpinner } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { alertCircleOutline, checkmarkCircleOutline, cloudOfflineOutline, settingsOutline } from 'ionicons/icons';

import { Almacen } from '../datos/almacen.service';
import { Sincronizador } from '../datos/sincronizador.service';

/** Chip que dice si todo está enviado al servidor. Tocarlo sincroniza (o lleva a Ajustes). */
@Component({
  selector: 'app-estado-sync',
  imports: [IonChip, IonIcon, IonLabel, IonSpinner],
  template: `
    <ion-chip
      role="button"
      tabindex="0"
      [color]="vista().color"
      (click)="tocar()"
      (keydown.enter)="tocar()"
      (keydown.space)="tocar(); $event.preventDefault()"
    >
      @if (sync.estado() === 'sincronizando') {
        <ion-spinner name="dots"></ion-spinner>
      } @else {
        <ion-icon [name]="vista().icono"></ion-icon>
      }
      <ion-label>{{ vista().texto }}</ion-label>
    </ion-chip>
  `,
  styles: `
    ion-chip {
      margin: 0 8px 0 0;
      height: 36px;
      font-size: 0.8rem;
      font-weight: 700;
      white-space: nowrap;
    }
    ion-spinner {
      width: 18px;
      height: 18px;
    }
  `,
})
export class EstadoSyncComponent {
  readonly sync = inject(Sincronizador);
  private readonly almacen = inject(Almacen);
  private readonly router = inject(Router);

  readonly vista = computed(() => {
    const pendientes = this.almacen.cantidadPendientes();
    const rechazados = this.almacen.cantidadRechazados();
    const cola = pendientes ? ` · ${pendientes}` : '';
    switch (this.sync.estado()) {
      case 'sin-config':
        return { color: 'primary', icono: 'settings-outline', texto: 'Configurar' };
      case 'sincronizando':
        return { color: 'medium', icono: '', texto: pendientes ? `Enviando ${pendientes}` : 'Actualizando' };
      case 'al-dia':
        // Lo que el servidor rechazó no está respaldado: no decir "Al día".
        if (rechazados) return { color: 'danger', icono: 'alert-circle-outline', texto: `${rechazados} sin respaldo` };
        return pendientes
          ? { color: 'medium', icono: 'cloud-offline-outline', texto: `${pendientes} sin enviar` }
          : { color: 'success', icono: 'checkmark-circle-outline', texto: 'Al día' };
      case 'error-clave':
        return { color: 'danger', icono: 'alert-circle-outline', texto: 'Revisar clave' };
      case 'error':
        return { color: 'danger', icono: 'alert-circle-outline', texto: 'Error' + cola };
      default:
        return { color: 'medium', icono: 'cloud-offline-outline', texto: 'Sin señal' + cola };
    }
  });

  constructor() {
    addIcons({ alertCircleOutline, checkmarkCircleOutline, cloudOfflineOutline, settingsOutline });
  }

  tocar(): void {
    const estado = this.sync.estado();
    if (estado === 'sin-config' || estado === 'error-clave' || estado === 'error' || this.almacen.cantidadRechazados() > 0) {
      void this.router.navigateByUrl('/tabs/ajustes');
    } else {
      void this.sync.sincronizar();
    }
  }
}
