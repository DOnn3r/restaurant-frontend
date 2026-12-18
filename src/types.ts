export type Role = 'ADMIN' | 'SERVEUR' | 'CUISINIER' | 'SERVEUR_CUISINIER';
export type ItemStatus = 'PENDING' | 'PREPARING' | 'READY' | 'SERVED';
export type OrderStatus = 'OPEN' | 'PAID' | 'CANCELLED';
export type Payment = 'CASH' | 'CARD' | 'MVOLA' | 'ORANGE_MONEY' | 'AIRTEL_MONEY' | 'OTHER';
export type DiscountType = 'PERCENT' | 'AMOUNT';

export interface User { id: number; username: string; fullName: string; role: Role; active: boolean }
export interface Dish {
  id: number; name: string; description: string | null; price: number;
  category: string; ingredients: string[]; available: boolean;
  /** false = servi directement (nems, sambos…), sans passer par la cuisine. */
  kitchen: boolean;
}
export interface TableView {
  id: number; label: string; seats: number; occupied: boolean;
  orderId: number | null; total: number; readyCount: number;
  serverId: number | null; serverName: string | null; openedAt: string | null;
}
export interface OrderItem {
  id: number; dishId: number | null; dishName: string; unitPrice: number; quantity: number;
  note: string | null; status: ItemStatus; createdAt: string; lineTotal: number;
  /** false = plat servi directement, jamais affiché en cuisine. */
  kitchen: boolean;
}
export interface Order {
  id: number; tableId: number; tableLabel: string; serverName: string; status: OrderStatus;
  createdAt: string; paidAt: string | null; items: OrderItem[];
  /** Somme des plats avant remise. */
  total: number;
  discountAmount: number; discountReason: string | null;
  /** Total après remise (TVA incluse) = chiffre d'affaires de la commande. */
  netTotal: number;
  taxRate: number; taxAmount: number; tipAmount: number;
  payments: { method: Payment; amount: number }[];
}
export interface BillLine { name: string; unitPrice: number; quantity: number; total: number }
export interface Bill {
  orderId: number; tableLabel: string; serverName: string; createdAt: string;
  lines: BillLine[]; total: number; unservedCount: number;
  /** TVA en % incluse dans les prix (0 = désactivée) et décimales des montants, fournies par le serveur. */
  taxRate: number; moneyScale: number;
}
export interface Ticket { orderId: number; tableLabel: string; serverName: string; createdAt: string; items: OrderItem[] }
export interface Expense { id: number; label: string; category: string; amount: number; date: string; paidFromCash: boolean }
export interface Stats {
  revenue: number; expenses: number; profit: number; orders: number; averageTicket: number;
  discounts: number; tips: number; tax: number;
  /** Période précédente de même durée (pour les « +9 % »). */
  previousRevenue: number; previousExpenses: number; previousOrders: number;
  days: { date: string; revenue: number; expenses: number }[];
  topDishes: { name: string; quantity: number; revenue: number }[];
  payments: { method: Payment; amount: number }[];
  expensesByCategory: { category: string; amount: number }[];
}
export interface CartLine { dish: Dish; quantity: number; note: string }

export const ROLE_LABEL: Record<Role, string> = { ADMIN: 'Admin', SERVEUR: 'Serveur', CUISINIER: 'Cuisinier', SERVEUR_CUISINIER: 'Serveur + Cuisinier' };
export const PAYMENT_LABEL: Record<Payment, string> = {
  CASH: 'Espèces', CARD: 'Carte', MVOLA: 'MVola', ORANGE_MONEY: 'Orange Money', AIRTEL_MONEY: 'Airtel Money', OTHER: 'Autre',
};
