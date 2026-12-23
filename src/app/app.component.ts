import { Component, inject } from '@angular/core';
import { IonApp, IonRouterOutlet, ToastController } from '@ionic/angular';

import { Almacen } from './datos/almacen.service';
import { Sincronizador } from './datos/sincronizador.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  imports: [IonApp, IonRouterOutlet],
})
export class AppComponent {
  private readonly toasts = inject(ToastController);

  constructor() {
    inject(Almacen).alFallar(() => void this.avisarFallo());
    void inject(Sincronizador).iniciar();
  }

  private async avisarFallo(): Promise<void> {
    const toast = await this.toasts.create({
      message: 'No se pudo guardar en el celular. Revisa que tenga espacio libre e intenta de nuevo.',
      duration: 6000,
      position: 'top',
      color: 'danger',
    });
    await toast.present();
  }
}
