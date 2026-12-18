import React, { useState } from 'react';
import { X, CreditCard, Building, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import { ConfirmationModal } from '../common/ConfirmationModal';
import { useToast } from '../../context/ToastContext';
import { onlyDigits, handleNumericKeyDown } from '../../utils/numberSanitizers';

const INITIAL_METHODS = [
  {
    id: 'pm-1',
    type: 'card',
    brand: 'Visa',
    last4: '4242',
    exp: '08/28',
    isDefault: true,
  },
  {
    id: 'pm-2',
    type: 'ach',
    brand: 'Chase Bank',
    last4: '9102',
    isDefault: false,
  },
];

export const PaymentMethodsModal = ({
  isOpen,
  onClose,
}) => {
  const toast = useToast();
  const [methods, setMethods] = useState(INITIAL_METHODS);
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [newType, setNewType] = useState('card');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExp, setCardExp] = useState('');
  const [cardCvc, setCardCvc] = useState('');
  const [deletingMethodId, setDeletingMethodId] = useState(null);

  if (!isOpen) return null;

  const handleSetDefault = (id) => {
    setMethods((prev) =>
      prev.map((m) => ({ ...m, isDefault: m.id === id }))
    );
    toast.success('Default payment method updated!');
  };

  const handleConfirmDelete = () => {
    if (!deletingMethodId) return;
    setMethods((prev) => prev.filter((m) => m.id !== deletingMethodId));
    setDeletingMethodId(null);
    toast.success('Payment method removed successfully.');
  };

  const handleAddSubmit = (e) => {
    e.preventDefault();
    if (!cardNumber) return;

    const newMethod = {
      id: `pm-${Date.now()}`,
      type: newType,
      brand: newType === 'card' ? 'Mastercard' : 'Bank ACH',
      last4: cardNumber.slice(-4) || '8812',
      exp: cardExp || '12/29',
      isDefault: methods.length === 0,
    };

    setMethods((prev) => [...prev, newMethod]);
    setIsAddingNew(false);
    setCardNumber('');
    setCardExp('');
    setCardCvc('');
    toast.success(`${newType === 'card' ? 'Payment card' : 'Bank ACH'} saved securely!`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal Card */}
      <div className="card-pop modal-enter modal-enter-active relative w-full max-w-lg p-6 sm:p-8 z-10 my-8">
        
        {/* Close Button */}
        <button
          onClick={onClose}
          className="btn btn-ghost btn-icon absolute top-4 right-4"
          aria-label="Close dialog"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 flex items-center justify-center">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <h2 className="title-section">Payment Methods</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Manage credit cards and bank ACH accounts for rent payments.</p>
          </div>
        </div>

        {!isAddingNew ? (
          <div className="space-y-4">
            {/* List of Methods */}
            <div className="space-y-2">
              {methods.map((m) => (
                <div
                  key={m.id}
                  className="card-inset p-4 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-500">
                      {m.type === 'card' ? <CreditCard className="w-4 h-4" /> : <Building className="w-4 h-4" />}
                    </div>
                    <div>
                      <strong className="text-slate-900 dark:text-white block font-grotesk">{m.brand} •••• {m.last4}</strong>
                      <span className="text-xs text-slate-400 font-mono">
                        {m.type === 'card' ? `Expires ${m.exp}` : 'Direct Bank ACH'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {m.isDefault ? (
                      <span className="badge badge-success font-mono flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Default
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSetDefault(m.id)}
                        className="btn-link btn-link-muted text-xs"
                      >
                        Set default
                      </button>
                    )}

                    {!m.isDefault && (
                      <button
                        type="button"
                        onClick={() => setDeletingMethodId(m.id)}
                        className="btn btn-ghost btn-ghost-danger btn-sm btn-icon"
                        title="Remove method"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Add New Trigger */}
            <button
              type="button"
              onClick={() => setIsAddingNew(true)}
              className="btn btn-secondary w-full"
            >
              <Plus className="w-4 h-4" />
              <span>+ Add New Payment Method</span>
            </button>
          </div>
        ) : (
          /* ADD NEW METHOD FORM */
          <form onSubmit={handleAddSubmit} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-2 mb-2">
              <button
                type="button"
                onClick={() => setNewType('card')}
                className={`option ${newType === 'card' ? 'is-active' : ''}`}
              >
                <CreditCard className="w-4 h-4" />
                <span>Card</span>
              </button>
              <button
                type="button"
                onClick={() => setNewType('ach')}
                className={`option ${newType === 'ach' ? 'is-active' : ''}`}
              >
                <Building className="w-4 h-4" />
                <span>Bank ACH</span>
              </button>
            </div>

            <div>
              <label className="label">
                {newType === 'card' ? 'Card Number' : 'Bank Account Number'}
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                placeholder={newType === 'card' ? '4532 •••• •••• 8812' : '981204882109'}
                value={cardNumber}
                onKeyDown={(e) => handleNumericKeyDown(e, false)}
                onChange={(e) => setCardNumber(onlyDigits(e.target.value))}
                className="input w-full"
              />
            </div>

            {newType === 'card' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Expiration</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="MM/YY"
                    maxLength={5}
                    value={cardExp}
                    onChange={(e) => setCardExp(e.target.value.replace(/[^0-9/]/g, ''))}
                    className="input w-full"
                  />
                </div>
                <div>
                  <label className="label">CVC Code</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="123"
                    value={cardCvc}
                    onKeyDown={(e) => handleNumericKeyDown(e, false)}
                    onChange={(e) => setCardCvc(onlyDigits(e.target.value))}
                    className="input w-full"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsAddingNew(false)}
                className="btn btn-secondary"
              >
                Back
              </button>
              <button
                type="submit"
                className="btn btn-primary"
              >
                Save Payment Instrument
              </button>
            </div>
          </form>
        )}

      </div>

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={Boolean(deletingMethodId)}
        onClose={() => setDeletingMethodId(null)}
        onConfirm={handleConfirmDelete}
        title="Remove Payment Method?"
        description="Are you sure you want to delete this payment instrument? You will need to re-add it to use it for future payments."
        confirmText="Remove Method"
        variant="danger"
      />
    </div>
  );
};
