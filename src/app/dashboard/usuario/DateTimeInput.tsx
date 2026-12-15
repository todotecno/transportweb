'use client';

import { useState, useRef, useEffect, useId } from 'react';

interface DateTimeInputProps {
  value: string; // ISO string o YYYY-MM-DDTHH:mm
  onChange: (value: string) => void;
  error?: string;
  label: string;
  required?: boolean;
}

const MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const DIAS_SEMANA = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];

export default function DateTimeInput({
  value,
  onChange,
  error,
  label,
  required = false,
}: DateTimeInputProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputId = useId();

  // Parsear valor inicial si existe
  const parseISO = (val: string) => {
    if (!val) return null;
    const d = new Date(val);
    if (isNaN(d.getTime())) return null;
    return d;
  };

  const initialDate = parseISO(value);

  // Estados locales
  const [selectedDay, setSelectedDay] = useState<number | null>(
    initialDate ? initialDate.getDate() : null
  );
  const [selectedMonth, setSelectedMonth] = useState<number | null>(
    initialDate ? initialDate.getMonth() : null
  );
  const [selectedYear, setSelectedYear] = useState<number | null>(
    initialDate ? initialDate.getFullYear() : null
  );

  // Mes y año que se están visualizando en el calendario
  const today = new Date();
  const [viewMonth, setViewMonth] = useState<number>(
    initialDate ? initialDate.getMonth() : today.getMonth()
  );
  const [viewYear, setViewYear] = useState<number>(
    initialDate ? initialDate.getFullYear() : today.getFullYear()
  );

  // Hora y minutos (formato 24h)
  const [hour, setHour] = useState<string>(
    initialDate ? String(initialDate.getHours()).padStart(2, '0') : '09'
  );
  const [minute, setMinute] = useState<string>(
    initialDate ? String(initialDate.getMinutes()).padStart(2, '0') : '00'
  );

  // Calendario abierto / cerrado
  const [isOpen, setIsOpen] = useState(false);

  // Sincronizar si cambia value desde afuera (ej: reset de formulario).
  // Patrón "ajustar estado durante el render" de React: no necesita efecto y
  // evita renders en cascada.
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    if (!value) {
      setSelectedDay(null);
      setSelectedMonth(null);
      setSelectedYear(null);
      setHour('09');
      setMinute('00');
    } else {
      const d = parseISO(value);
      if (d) {
        setSelectedDay(d.getDate());
        setSelectedMonth(d.getMonth());
        setSelectedYear(d.getFullYear());
        setViewMonth(d.getMonth());
        setViewYear(d.getFullYear());
        setHour(String(d.getHours()).padStart(2, '0'));
        setMinute(String(d.getMinutes()).padStart(2, '0'));
      }
    }
  }

  // Cerrar calendario al hacer click afuera
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Notificar cambio al padre
  const emitChange = (
    d: number | null,
    m: number | null,
    y: number | null,
    h: string,
    min: string
  ) => {
    if (d === null || m === null || y === null) {
      onChange('');
      return;
    }
    const yyyy = String(y);
    const mm = String(m + 1).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    const hh = String(h || '00').padStart(2, '0');
    const mmm = String(min || '00').padStart(2, '0');
    onChange(`${yyyy}-${mm}-${dd}T${hh}:${mmm}`);
  };

  const handleSelectDate = (day: number) => {
    setSelectedDay(day);
    setSelectedMonth(viewMonth);
    setSelectedYear(viewYear);
    emitChange(day, viewMonth, viewYear, hour, minute);
    setIsOpen(false);
  };

  const handleHourChange = (newHour: string) => {
    setHour(newHour);
    if (selectedDay !== null && selectedMonth !== null && selectedYear !== null) {
      emitChange(selectedDay, selectedMonth, selectedYear, newHour, minute);
    }
  };

  const handleMinuteChange = (newMin: string) => {
    setMinute(newMin);
    if (selectedDay !== null && selectedMonth !== null && selectedYear !== null) {
      emitChange(selectedDay, selectedMonth, selectedYear, hour, newMin);
    }
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(viewYear - 1);
    } else {
      setViewMonth(viewMonth - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(viewYear + 1);
    } else {
      setViewMonth(viewMonth + 1);
    }
  };

  // Texto formateado en DD/MM/AAAA
  const formattedDateText =
    selectedDay !== null && selectedMonth !== null && selectedYear !== null
      ? `${String(selectedDay).padStart(2, '0')}/${String(selectedMonth + 1).padStart(2, '0')}/${selectedYear}`
      : '';

  // Calcular días del mes para el calendario
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  // Día de la semana del primer día del mes (0 = domingo, 1 = lunes, ..., 6 = sábado)
  // Convertimos a base Lunes: 0 = Lu, ..., 6 = Do
  const firstDayOfWeek = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7;

  return (
    <div className="relative" ref={containerRef}>
      <label htmlFor={inputId} className="mb-1 block text-sm font-medium text-gray-700">
        {label} {required && <span className="text-red-500">*</span>}
      </label>

      <div className="flex flex-col gap-3 sm:flex-row">
        {/* Selector de Fecha con DD/MM/AAAA */}
        <div className="relative flex-1">
          <div className="relative flex items-center">
            <input
              id={inputId}
              type="text"
              readOnly
              onClick={() => setIsOpen(!isOpen)}
              value={formattedDateText}
              placeholder="DD/MM/AAAA"
              className={`w-full cursor-pointer rounded-lg border bg-white py-2 pl-3 pr-10 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                error ? 'border-red-500' : 'border-gray-300'
              }`}
            />
            <button
              type="button"
              onClick={() => setIsOpen(!isOpen)}
              className="absolute right-2 p-1 text-gray-500 hover:text-gray-700 focus:outline-none"
              title="Abrir calendario"
              aria-label="Abrir calendario"
            >
              📅
            </button>
          </div>

          {/* Popover del Calendario */}
          {isOpen && (
            <div className="absolute left-0 z-50 mt-1 w-72 rounded-lg border border-gray-200 bg-white p-4 shadow-xl sm:left-auto">
              {/* Header: Mes, Año y navegación */}
              <div className="mb-3 flex items-center justify-between">
                <button
                  type="button"
                  onClick={prevMonth}
                  className="rounded p-1 font-bold text-gray-600 hover:bg-gray-100"
                  aria-label="Mes anterior"
                >
                  ◀
                </button>
                <div className="text-sm font-semibold text-gray-800">
                  {MESES[viewMonth]} {viewYear}
                </div>
                <button
                  type="button"
                  onClick={nextMonth}
                  className="rounded p-1 font-bold text-gray-600 hover:bg-gray-100"
                  aria-label="Mes siguiente"
                >
                  ▶
                </button>
              </div>

              {/* Días de la semana */}
              <div className="mb-1 grid grid-cols-7 gap-1 text-center text-xs font-semibold text-gray-500">
                {DIAS_SEMANA.map((d) => (
                  <div key={d} className="py-1">
                    {d}
                  </div>
                ))}
              </div>

              {/* Grilla de días */}
              <div className="grid grid-cols-7 gap-1 text-center">
                {/* Espacios vacíos antes del primer día */}
                {Array.from({ length: firstDayOfWeek }).map((_, i) => (
                  <div key={`empty-${i}`} className="py-1.5" />
                ))}

                {/* Días del mes */}
                {Array.from({ length: daysInMonth }).map((_, i) => {
                  const day = i + 1;
                  const isSelected =
                    selectedDay === day && selectedMonth === viewMonth && selectedYear === viewYear;
                  const isToday =
                    today.getDate() === day &&
                    today.getMonth() === viewMonth &&
                    today.getFullYear() === viewYear;

                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => handleSelectDate(day)}
                      className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                        isSelected
                          ? 'bg-blue-600 font-bold text-white'
                          : isToday
                            ? 'bg-blue-50 font-bold text-blue-700 hover:bg-blue-100'
                            : 'text-gray-800 hover:bg-gray-100'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>

              {/* Botón rápido "Hoy" */}
              <div className="mt-3 border-t border-gray-100 pt-2 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setViewMonth(today.getMonth());
                    setViewYear(today.getFullYear());
                    handleSelectDate(today.getDate());
                  }}
                  className="text-xs font-medium text-blue-600 hover:text-blue-800"
                >
                  Seleccionar Hoy
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Selector de Hora (24h) */}
        <div className="flex items-center justify-center gap-1.5 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 shadow-sm sm:w-48">
          <label className="mr-1 text-xs font-medium text-gray-500">Hora:</label>
          <select
            value={hour}
            onChange={(e) => handleHourChange(e.target.value)}
            className="cursor-pointer bg-transparent text-sm font-medium text-gray-900 focus:outline-none"
            aria-label="Hora"
          >
            {Array.from({ length: 24 }).map((_, i) => {
              const h = String(i).padStart(2, '0');
              return (
                <option key={h} value={h} className="bg-white text-gray-900">
                  {h}
                </option>
              );
            })}
          </select>
          <span className="font-bold text-gray-500">:</span>
          <select
            value={minute}
            onChange={(e) => handleMinuteChange(e.target.value)}
            className="cursor-pointer bg-transparent text-sm font-medium text-gray-900 focus:outline-none"
            aria-label="Minutos"
          >
            {/* Intervalos de 5 min + valor inicial si no es múltiplo de 5 */}
            {(() => {
              const base = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];
              const initial = minute.padStart(2, '0');
              const minutes = base.includes(initial) ? base : [...base, initial].sort();
              return minutes.map((m) => (
                <option key={m} value={m} className="bg-white text-gray-900">
                  {m}
                </option>
              ));
            })()}
          </select>
        </div>
      </div>

      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
      <p className="mt-1 text-xs text-gray-500">
        Formato obligatorio: Día / Mes / Año (DD/MM/AAAA) · Horario 24h
      </p>
    </div>
  );
}
