import type { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'tabs',
    loadChildren: () => import('./tabs/tabs.routes').then((m) => m.routes),
  },
  {
    path: 'pedido/nuevo',
    loadComponent: () => import('./paginas/pedido-form.page').then((m) => m.PedidoFormPage),
  },
  {
    path: 'pedido/:id/editar',
    loadComponent: () => import('./paginas/pedido-form.page').then((m) => m.PedidoFormPage),
  },
  {
    path: 'pedido/:id',
    loadComponent: () => import('./paginas/pedido-detalle.page').then((m) => m.PedidoDetallePage),
  },
  {
    path: 'cliente/:id',
    loadComponent: () => import('./paginas/cliente-detalle.page').then((m) => m.ClienteDetallePage),
  },
  {
    path: 'informe',
    loadComponent: () => import('./paginas/informe.page').then((m) => m.InformePage),
  },
  { path: '', redirectTo: '/tabs/inicio', pathMatch: 'full' },
  { path: '**', redirectTo: '/tabs/inicio' },
];
