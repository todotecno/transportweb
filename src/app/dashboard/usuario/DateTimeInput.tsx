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
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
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
  const [selectedDay, setSelectedDay] = useState<number | null>(initialDate ? initialDate.getDate() : null);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(initialDate ? initialDate.getMonth() : null);
  const [selectedYear, setSelectedYear] = useState<number | null>(initialDate ? initialDate.getFullYear() : null);

  // Mes y año que se están visualizando en el calendario
  const today = new Date();
  const [viewMonth, setViewMonth] = useState<number>(initialDate ? initialDate.getMonth() : today.getMonth());
  const [viewYear, setViewYear] = useState<number>(initialDate ? initialDate.getFullYear() : today.getFullYear());

  // Hora y minutos (formato 24h)
  const [hour, setHour] = useState<string>(
    initialDate ? String(initialDate.getHours()).padStart(2, '0') : '09'
  );
  const [minute, setMinute] = useState<string>(
    initialDate ? String(initialDate.getMinutes()).padStart(2, '0') : '00'
  );

  // Calendario abierto / cerrado
  const [isOpen, setIsOpen] = useState(false);

  // Sincronizar si cambia value desde afuera (ej: reset de formulario)
  useEffect(() => {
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
  }, [value]);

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
  const emitChange = (d: number | null, m: number | null, y: number | null, h: string, min: string) => {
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
      <label htmlFor={inputId} className="block text-sm font-medium text-gray-700 mb-1">
        {label} {required && <span className="text-red-500">*</span>}
      </label>

      <div className="flex flex-col sm:flex-row gap-3">
        {/* Selector de Fecha con DD/MM/AAAA */}
        <div className="flex-1 relative">
          <div className="relative flex items-center">
            <input
              id={inputId}
              type="text"
              readOnly
              onClick={() => setIsOpen(!isOpen)}
              value={formattedDateText}
              placeholder="DD/MM/AAAA"
              className={`w-full pl-3 pr-10 py-2 border rounded-lg shadow-sm text-gray-900 bg-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                error ? 'border-red-500' : 'border-gray-300'
              }`}
            />
            <button
              type="button"
              onClick={() => setIsOpen(!isOpen)}
              className="absolute right-2 text-gray-500 hover:text-gray-700 p-1 focus:outline-none"
              title="Abrir calendario"
              aria-label="Abrir calendario"
            >
              📅
            </button>
          </div>

          {/* Popover del Calendario */}
          {isOpen && (
            <div className="absolute z-50 mt-1 bg-white border border-gray-200 rounded-lg shadow-xl p-4 w-72 left-0 sm:left-auto">
              {/* Header: Mes, Año y navegación */}
              <div className="flex items-center justify-between mb-3">
                <button
                  type="button"
                  onClick={prevMonth}
                  className="p-1 hover:bg-gray-100 rounded text-gray-600 font-bold"
                  aria-label="Mes anterior"
                >
                  ◀
                </button>
                <div className="font-semibold text-gray-800 text-sm">
                  {MESES[viewMonth]} {viewYear}
                </div>
                <button
                  type="button"
                  onClick={nextMonth}
                  className="p-1 hover:bg-gray-100 rounded text-gray-600 font-bold"
                  aria-label="Mes siguiente"
                >
                  ▶
                </button>
              </div>

              {/* Días de la semana */}
              <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-gray-500 mb-1">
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
                    selectedDay === day &&
                    selectedMonth === viewMonth &&
                    selectedYear === viewYear;
                  const isToday =
                    today.getDate() === day &&
                    today.getMonth() === viewMonth &&
                    today.getFullYear() === viewYear;

                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => handleSelectDate(day)}
                      className={`py-1.5 text-xs rounded-md font-medium transition-colors ${
                        isSelected
                          ? 'bg-blue-600 text-white font-bold'
                          : isToday
                          ? 'bg-blue-50 text-blue-700 font-bold hover:bg-blue-100'
                          : 'text-gray-800 hover:bg-gray-100'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>

              {/* Botón rápido "Hoy" */}
              <div className="mt-3 pt-2 border-t border-gray-100 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setViewMonth(today.getMonth());
                    setViewYear(today.getFullYear());
                    handleSelectDate(today.getDate());
                  }}
                  className="text-xs text-blue-600 hover:text-blue-800 font-medium"
                >
                  Seleccionar Hoy
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Selector de Hora (24h) */}
        <div className="flex items-center gap-1.5 bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 shadow-sm sm:w-48 justify-center">
          <label className="text-xs text-gray-500 font-medium mr-1">Hora:</label>
          <select
            value={hour}
            onChange={(e) => handleHourChange(e.target.value)}
            className="bg-transparent text-gray-900 font-medium text-sm focus:outline-none cursor-pointer"
            aria-label="Hora"
          >
            {Array.from({ length: 24 }).map((_, i) => {
              const h = String(i).padStart(2, '0');
              return (
                <option key={h} value={h} className="text-gray-900 bg-white">
                  {h}
                </option>
              );
            })}
          </select>
          <span className="text-gray-500 font-bold">:</span>
          <select
            value={minute}
            onChange={(e) => handleMinuteChange(e.target.value)}
            className="bg-transparent text-gray-900 font-medium text-sm focus:outline-none cursor-pointer"
            aria-label="Minutos"
          >
            {/* Intervalos de 5 min + valor inicial si no es múltiplo de 5 */}
            {(() => {
              const base = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];
              const initial = minute.padStart(2, '0');
              const minutes = base.includes(initial) ? base : [...base, initial].sort();
              return minutes.map((m) => (
                <option key={m} value={m} className="text-gray-900 bg-white">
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
