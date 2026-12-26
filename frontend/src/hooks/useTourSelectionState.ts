import { useEffect, useMemo, useRef, useState } from "react";
import type { ServiceOption } from "@/api/serviceApi";
import { getTodayVietnamIso } from "@/utils/formatDate";
import {
  validateTourSelection,
  type TourGuestPolicyConstraint,
} from "@/utils/validateTourBooking";

export function useTourSelectionState(
  options: ServiceOption[],
  selectedOptionId: string,
  liveRemainingByDate?: Record<string, number>,
  initialSelection?: { startDate?: string; quantity?: number }
) {
  const todayIso = useMemo(() => getTodayVietnamIso(), []);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.id === selectedOptionId) ?? null,
    [options, selectedOptionId]
  );

  const minGuests = selectedOption?.minGuests ?? 1;
  const maxGuests = selectedOption?.maxGuests ?? null;
  const bookingRules = selectedOption?.bookingRules ?? null;

  const scheduleDates = useMemo(
    () =>
      (selectedOption?.scheduleDates ?? [])
        .filter((item) => item.date >= todayIso)
        .map((item) => {
          const liveKey = `${selectedOptionId}:${item.date}`;
          const liveRemaining = liveRemainingByDate?.[liveKey];
          return liveRemaining !== undefined
            ? { ...item, remainingQuantity: liveRemaining }
            : item;
        }),
    [selectedOption, selectedOptionId, todayIso, liveRemainingByDate]
  );
  const allowedDates = useMemo(
    () => scheduleDates.map((item) => item.date),
    [scheduleDates]
  );
  const defaultDepartureDate = useMemo(() => {
    const firstEnough = scheduleDates.find((d) => d.remainingQuantity >= minGuests);
    const firstOpen = scheduleDates.find((d) => d.remainingQuantity > 0);
    return firstEnough?.date ?? firstOpen?.date ?? scheduleDates[0]?.date ?? todayIso;
  }, [scheduleDates, minGuests, todayIso]);

  const [startDate, setStartDate] = useState<string>(
    () => initialSelection?.startDate || defaultDepartureDate
  );
  const [quantityText, setQuantityText] = useState<string>(() =>
    String(initialSelection?.quantity ?? minGuests)
  );
  const prevOptionIdRef = useRef<string>(selectedOptionId);

  useEffect(() => {
    if (prevOptionIdRef.current !== selectedOptionId) {
      prevOptionIdRef.current = selectedOptionId;
      setQuantityText(String(minGuests));
      setStartDate(defaultDepartureDate);
    }
  }, [selectedOptionId, minGuests, defaultDepartureDate]);

  useEffect(() => {
    if (allowedDates.length > 0 && startDate !== "" && !allowedDates.includes(startDate)) {
      setStartDate(defaultDepartureDate);
    }
  }, [allowedDates, defaultDepartureDate, startDate]);

  const selectedSchedule = useMemo(
    () => scheduleDates.find((item) => item.date === startDate) ?? null,
    [scheduleDates, startDate]
  );

  const guestPolicy = useMemo<TourGuestPolicyConstraint>(
    () => ({
      minGuests,
      maxGuests,
      maxAvailableGuests: selectedSchedule?.remainingQuantity,
      belowMinGuestsMessage: bookingRules?.belowMinGuestsMessage ?? null,
    }),
    [minGuests, maxGuests, selectedSchedule, bookingRules]
  );

  const selectionErrors = useMemo(
    () =>
      validateTourSelection(
        { optionId: selectedOptionId, startDate, quantity: quantityText },
        allowedDates.length > 0 ? allowedDates : undefined,
        guestPolicy
      ),
    [selectedOptionId, startDate, quantityText, allowedDates, guestPolicy]
  );

  return {
    todayIso,
    selectedOption,
    minGuests,
    maxGuests,
    bookingRules,
    scheduleDates,
    allowedDates,
    selectedSchedule,
    guestPolicy,
    startDate,
    setStartDate,
    quantityText,
    setQuantityText,
    selectionErrors,
  };
}

