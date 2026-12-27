import { Loader2 } from "lucide-react";
import type { PriceChangedDetails } from "@/api/bookingApi";
import type { ServiceType } from "@/api/serviceApi";
import { BookingExceptionBanner } from "@/components/booking/BookingExceptionBanner";
import { BookingPendingRecoveryPanel } from "@/components/booking/BookingPendingRecoveryPanel";
import { PriceChangedAlert } from "@/components/booking/PriceChangedAlert";
import { Button } from "@/components/ui/Button";
import type { PendingBookingRecord } from "@/utils/bookingPendingStorage";

interface BookingSubmitFeedbackProps {
  serviceType: ServiceType;
  submitLabel: string;
  submitDisabled: boolean;
  submitting: boolean;
  checkingStatus: boolean;
  priceChange: PriceChangedDetails | null;
  pendingBooking: PendingBookingRecord | null;
  submitError: unknown;
  lookupMessage: string | null;
  lookupError: string | null;
  onConfirmNewPrice: () => void;
  onDismissPriceChange: () => void;
  onCheckStatus: () => void;
  onRetryPending: () => void;
  onResetExpiredPending: () => void;
}

export function BookingSubmitFeedback({
  serviceType,
  submitLabel,
  submitDisabled,
  submitting,
  checkingStatus,
  priceChange,
  pendingBooking,
  submitError,
  lookupMessage,
  lookupError,
  onConfirmNewPrice,
  onDismissPriceChange,
  onCheckStatus,
  onRetryPending,
  onResetExpiredPending,
}: BookingSubmitFeedbackProps) {
  return (
    <>
      {priceChange && (
        <PriceChangedAlert
          serviceType={serviceType}
          details={priceChange}
          submitting={submitting}
          onConfirmNewPrice={onConfirmNewPrice}
          onDismiss={onDismissPriceChange}
        />
      )}

      {pendingBooking && (
        <BookingPendingRecoveryPanel
          pending={pendingBooking}
          submitting={submitting}
          checkingStatus={checkingStatus}
          lookupMessage={lookupMessage}
          lookupError={lookupError}
          onCheckStatus={onCheckStatus}
          onRetry={onRetryPending}
          onStartFresh={onResetExpiredPending}
        />
      )}

      <BookingExceptionBanner serviceType={serviceType} error={submitError} />

      <div>
        <Button
          type="submit"
          size="lg"
          className="h-12 w-full px-7 text-[15px] sm:w-auto sm:min-w-[220px]"
          disabled={submitDisabled}
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Đang xử lý...</span>
            </>
          ) : (
            <span>{submitLabel}</span>
          )}
        </Button>
      </div>
    </>
  );
}

