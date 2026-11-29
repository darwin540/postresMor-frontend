import type { Routes } from '@angular/router';

import { TabsPage } from './tabs.page';

export const routes: Routes = [
  {
    path: '',
    component: TabsPage,
    children: [
      { path: 'inicio', loadComponent: () => import('../paginas/inicio.page').then((m) => m.InicioPage) },
      { path: 'pedidos', loadComponent: () => import('../paginas/pedidos.page').then((m) => m.PedidosPage) },
      { path: 'inventario', loadComponent: () => import('../paginas/inventario.page').then((m) => m.InventarioPage) },
      { path: 'clientes', loadComponent: () => import('../paginas/clientes.page').then((m) => m.ClientesPage) },
      { path: 'ajustes', loadComponent: () => import('../paginas/ajustes.page').then((m) => m.AjustesPage) },
      { path: '', redirectTo: '/tabs/inicio', pathMatch: 'full' },
    ],
  },
];
