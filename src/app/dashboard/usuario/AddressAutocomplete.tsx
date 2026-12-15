'use client';

import { useState, useRef, useEffect, useCallback, ChangeEvent, KeyboardEvent } from 'react';

interface AddressAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  onSelect: (address: string, lat: number, lng: number) => void;
  onManualChange?: (value: string) => void; // Called when user types (not selects)
  placeholder?: string;
  className?: string;
  error?: string;
  label: string;
  required?: boolean;
}

export default function AddressAutocomplete({
  value,
  onChange,
  onSelect,
  onManualChange,
  placeholder = 'Escribe una dirección...',
  className = '',
  error,
  label,
  required = false,
}: AddressAutocompleteProps) {
  const [suggestions, setSuggestions] = useState<Array<{ display_name: string; lat: string; lon: string }>>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const debounceRef = useRef<NodeJS.Timeout | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  // Track if the current value came from a selection (to avoid firing onManualChange)
  const lastSelectedValueRef = useRef<string>('');

  const fetchSuggestions = useCallback(async (query: string) => {
    if (query.length < 3) {
      setSuggestions([]);
      return;
    }

    // Cancel previous request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&accept-language=es&limit=5&addressdetails=1`,
        { signal: controller.signal }
      );
      if (controller.signal.aborted) return;
      const data: Array<{ display_name: string; lat: string; lon: string }> = await response.json();
      if (controller.signal.aborted) return;
      setSuggestions(data);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return; // Ignore aborted requests
      console.error('Error fetching suggestions:', err);
      setSuggestions([]);
    }
  }, []);

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const newValue = e.target.value;
    onChange(newValue);

    // If user is manually typing (value differs from last selected), notify parent to reset coords
    if (newValue !== lastSelectedValueRef.current && onManualChange) {
      onManualChange(newValue);
    }

    if (debounceRef.current) clearTimeout(debounceRef.current);
    // Nominatim rate limit: 1 request per second
    debounceRef.current = setTimeout(() => {
      fetchSuggestions(newValue);
    }, 1000);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!showSuggestions || suggestions.length === 0) return;

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedIndex(prev => (prev + 1) % suggestions.length);
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedIndex(prev => (prev - 1 + suggestions.length) % suggestions.length);
        break;
      case 'Enter':
        e.preventDefault();
        if (selectedIndex >= 0 && suggestions[selectedIndex]) {
          const s = suggestions[selectedIndex];
          onSelect(s.display_name, parseFloat(s.lat), parseFloat(s.lon));
          lastSelectedValueRef.current = s.display_name;
          setShowSuggestions(false);
          setSelectedIndex(-1);
        }
        break;
      case 'Escape':
        setShowSuggestions(false);
        setSelectedIndex(-1);
        break;
    }
  };

  const handleFocus = () => {
    if (suggestions.length > 0) {
      setShowSuggestions(true);
    }
  };

  const handleBlur = () => {
    // Delay to allow click on suggestion
    setTimeout(() => setShowSuggestions(false), 200);
  };

  const handleSuggestionClick = (s: { display_name: string; lat: string; lon: string }) => {
    onSelect(s.display_name, parseFloat(s.lat), parseFloat(s.lon));
    lastSelectedValueRef.current = s.display_name;
    setShowSuggestions(false);
    setSelectedIndex(-1);
    inputRef.current?.focus();
  };

  // Sync lastSelectedValueRef when value changes externally (e.g., parent reset)
  useEffect(() => {
    if (value && value !== lastSelectedValueRef.current) {
      // Value changed externally, assume it's a new selection or reset
      // We don't update lastSelectedValueRef here to allow onManualChange to fire
      // if user starts typing again
    }
  }, [value]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (abortControllerRef.current) abortControllerRef.current.abort();
    };
  }, []);

  return (
    <div className="relative">
      <label htmlFor={label.toLowerCase()} className="block text-sm font-medium text-gray-700 mb-1">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          id={label.toLowerCase()}
          value={value}
          onChange={handleInputChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          className={`w-full px-3 py-2 border rounded-lg shadow-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${error ? 'border-red-500' : 'border-gray-300'} ${className}`}
          aria-autocomplete="list"
          aria-controls="suggestions-list"
          aria-expanded={showSuggestions && suggestions.length > 0}
          role="combobox"
        />
        {showSuggestions && suggestions.length > 0 && (
          <ul
            ref={listRef}
            id="suggestions-list"
            role="listbox"
            className="absolute z-10 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-y-auto"
          >
            {suggestions.map((s, idx) => (
              <li
                key={idx}
                role="option"
                aria-selected={idx === selectedIndex}
                onClick={() => handleSuggestionClick(s)}
                onMouseEnter={() => setSelectedIndex(idx)}
                className={`px-3 py-2 cursor-pointer ${idx === selectedIndex ? 'bg-blue-50 text-blue-900' : 'hover:bg-gray-50'}`}
              >
                <p className="text-sm font-medium">{s.display_name.split(',')[0]}</p>
                <p className="text-xs text-gray-500 truncate">{s.display_name}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  );
}