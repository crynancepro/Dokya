import React, { useEffect, useState } from 'react';
import {
  Car,
  CheckCircle2,
  Clock,
  Loader2,
  XCircle,
  Zap
} from 'lucide-react';
import { ServiceOrder, ServiceOrderItem, formatFCFA } from '../../types/homeServices';
import {
  cancelOrderVehicleItem,
  subscribeToOrderItems
} from '../../lib/homeServicesDb';

interface OrderVehicleChecklistProps {
  order: ServiceOrder;
  clientId: string;
  onItemCancelled?: (message: string) => void;
  onError?: (message: string) => void;
}

function getItemStatusMeta(status: ServiceOrderItem['status']) {
  switch (status) {
    case 'en_cours':
      return {
        label: 'En cours',
        badgeClass: 'bg-blue-100 text-[#0052D4] border-blue-200',
        dotClass: 'bg-[#0052D4] animate-pulse'
      };
    case 'termine':
      return {
        label: 'Terminé',
        badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
        dotClass: 'bg-emerald-500'
      };
    case 'annule':
      return {
        label: 'Annulé',
        badgeClass: 'bg-rose-100 text-rose-700 border-rose-200',
        dotClass: 'bg-rose-500'
      };
    default:
      return {
        label: 'En attente',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
        dotClass: 'bg-slate-400'
      };
  }
}

export const OrderVehicleChecklist: React.FC<OrderVehicleChecklistProps> = ({
  order,
  clientId,
  onItemCancelled,
  onError
}) => {
  const [items, setItems] = useState<ServiceOrderItem[]>([]);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const shouldSubscribe =
    order.serviceType === 'car_wash' &&
    (Boolean(order.isGroupOrder) || (order.vehicleCount ?? 0) >= 2);

  useEffect(() => {
    if (!shouldSubscribe) return;
    const unsub = subscribeToOrderItems(order.id, setItems);
    return () => unsub();
  }, [order.id, shouldSubscribe]);

  if (!shouldSubscribe || items.length === 0) return null;

  const canModifyOrder = [
    'pending',
    'paid_pending_dispatch',
    'accepted',
    'arrived',
    'in_progress'
  ].includes(order.status);

  const activeItems = items.filter((i) => i.status !== 'annule');
  const completedCount = activeItems.filter((i) => i.status === 'termine').length;

  const handleConfirmCancelItem = async (item: ServiceOrderItem) => {
    setCancellingId(item.id);
    try {
      const res = await cancelOrderVehicleItem({
        orderId: order.id,
        itemId: item.id,
        clientId
      });
      setConfirmingId(null);
      if (res.orderCancelled) {
        onItemCancelled?.(
          `Tous les véhicules de la commande ${order.id} ont été annulés.`
        );
      } else if (res.orderCompleted) {
        onItemCancelled?.(
          `Véhicule annulé. Les véhicules déjà lavés clôturent la commande ${order.id} (${formatFCFA(res.newTotal)}).`
        );
      } else {
        onItemCancelled?.(
          `Véhicule #${item.orderIndex} annulé · Nouveau total : ${formatFCFA(res.newTotal)} (${res.activeVehicleCount} véhicule${res.activeVehicleCount > 1 ? 's' : ''} actif${res.activeVehicleCount > 1 ? 's' : ''}).`
        );
      }
    } catch (err: any) {
      onError?.(err?.message || 'Impossible d’annuler ce véhicule.');
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="rounded-2xl bg-slate-50/90 border border-slate-200 p-3.5 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-200/80">
        <span className="text-xs font-extrabold text-slate-900 inline-flex items-center gap-1.5">
          <Car className="w-4 h-4 text-[#0052D4]" />
          <span>
            Détail multi-véhicules ({completedCount}/{activeItems.length} terminé
            {completedCount > 1 ? 's' : ''})
          </span>
        </span>
        {typeof order.estimatedDurationMinutes === 'number' &&
          order.estimatedDurationMinutes > 0 && (
            <span className="text-[11px] font-bold text-slate-500 inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>~{order.estimatedDurationMinutes} min estimées</span>
            </span>
          )}
      </div>

      <div className="space-y-2">
        {items.map((item) => {
          const meta = getItemStatusMeta(item.status);
          const isCancelled = item.status === 'annule';
          const canCancelItem = canModifyOrder && item.status === 'en_attente';
          const isConfirming = confirmingId === item.id;
          const isCancelling = cancellingId === item.id;

          const idLabel = [
            item.vehicleModel,
            item.vehicleColor,
            item.vehiclePlate
          ]
            .filter(Boolean)
            .join(' · ');

          return (
            <div
              key={item.id}
              className={`rounded-xl border p-2.5 sm:p-3 transition-colors ${
                isCancelled
                  ? 'bg-slate-100/70 border-slate-200/70 opacity-65'
                  : item.status === 'en_cours'
                    ? 'bg-white border-[#0052D4]/40 ring-1 ring-[#0052D4]/15'
                    : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  {item.vehiclePhotoBase64 ? (
                    <img
                      src={item.vehiclePhotoBase64}
                      alt={item.vehicleModel || item.vehicleType}
                      className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-lg bg-sky-50 text-[#0052D4] border border-sky-100 flex items-center justify-center font-mono text-xs font-extrabold shrink-0">
                      #{item.orderIndex}
                    </div>
                  )}

                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-xs font-extrabold ${
                          isCancelled
                            ? 'line-through text-slate-500'
                            : 'text-slate-900'
                        }`}
                      >
                        {item.vehicleType}
                      </span>
                      {item.isUrgent ? (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-extrabold border border-amber-200">
                          <Zap className="w-2.5 h-2.5 fill-amber-500 text-amber-600" />
                          <span>Urgent</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">
                          Standard
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${meta.badgeClass}`}
                      >
                        {item.status === 'termine' ? (
                          <CheckCircle2 className="w-2.5 h-2.5" />
                        ) : item.status === 'annule' ? (
                          <XCircle className="w-2.5 h-2.5" />
                        ) : (
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`}
                          />
                        )}
                        <span>{meta.label}</span>
                      </span>
                    </div>

                    {idLabel && (
                      <p className="text-[11px] font-medium text-slate-600 truncate">
                        {idLabel}
                      </p>
                    )}
                    {item.notes && (
                      <p className="text-[11px] text-slate-500 italic truncate">
                        Note : {item.notes}
                      </p>
                    )}
                  </div>
                </div>

                <div className="text-right shrink-0 space-y-1">
                  <p
                    className={`font-mono text-xs font-extrabold tabular-nums ${
                      isCancelled
                        ? 'line-through text-slate-400'
                        : 'text-slate-900'
                    }`}
                  >
                    {formatFCFA(item.unitPrice)}
                  </p>
                  {canCancelItem && !isConfirming && (
                    <button
                      type="button"
                      onClick={() => setConfirmingId(item.id)}
                      className="text-[11px] font-bold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                    >
                      Annuler
                    </button>
                  )}
                </div>
              </div>

              {canCancelItem && isConfirming && (
                <div className="mt-2 pt-2 border-t border-rose-100 flex flex-wrap items-center justify-between gap-2 bg-rose-50/70 -mx-1 px-2.5 py-2 rounded-lg">
                  <span className="text-[11px] font-bold text-rose-900">
                    Retirer ce véhicule de la commande ?
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isCancelling}
                      onClick={() => setConfirmingId(null)}
                      className="min-h-[30px] px-2.5 rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-slate-700 cursor-pointer"
                    >
                      Non
                    </button>
                    <button
                      type="button"
                      disabled={isCancelling}
                      onClick={() => void handleConfirmCancelItem(item)}
                      className="min-h-[30px] px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                    >
                      {isCancelling ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <XCircle className="w-3 h-3" />
                      )}
                      <span>Confirmer</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
