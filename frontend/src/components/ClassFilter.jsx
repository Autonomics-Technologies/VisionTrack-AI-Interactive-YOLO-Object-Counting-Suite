import React, { useState, useMemo } from 'react';
import { Search } from 'lucide-react';

export default function ClassFilter({ classes = {}, selectedClasses, onSelectionChange }) {
  const [search, setSearch] = useState('');

  const classList = useMemo(() => {
    return Object.entries(classes).map(([idStr, name]) => ({
      id: parseInt(idStr, 10),
      name: String(name),
    }));
  }, [classes]);

  const filteredList = useMemo(() => {
    if (!search.trim()) return classList;
    const q = search.toLowerCase();
    return classList.filter(c => c.name.toLowerCase().includes(q) || String(c.id).includes(q));
  }, [classList, search]);

  const toggleClass = (id) => {
    if (selectedClasses.includes(id)) {
      onSelectionChange(selectedClasses.filter(c => c !== id));
    } else {
      onSelectionChange([...selectedClasses, id]);
    }
  };

  const selectAll = () => onSelectionChange(classList.map(c => c.id));
  const clearAll = () => onSelectionChange([]);
  const selectPreset = (names) => {
    const ids = classList
      .filter(c => names.some(n => c.name.toLowerCase().includes(n)))
      .map(c => c.id);
    onSelectionChange(ids);
  };

  const isAllSelected = selectedClasses.length === classList.length && classList.length > 0;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-frost-400">
          Target Classes
        </span>
        <span className="text-[11px] font-mono text-frost-500">
          {selectedClasses.length}/{classList.length}
        </span>
      </div>

      {/* Quick Presets */}
      <div className="flex items-center gap-1.5 text-[11px]">
        <button
          type="button"
          onClick={isAllSelected ? clearAll : selectAll}
          className="px-2 py-1 rounded bg-polar-950/60 border border-polar-700/70 hover:border-polar-700 text-frost-200 transition-colors"
        >
          {isAllSelected ? 'None' : 'All'}
        </button>
        <button
          type="button"
          onClick={() => selectPreset(['car', 'truck', 'bus', 'motorcycle', 'bicycle'])}
          className="px-2 py-1 rounded bg-polar-950/60 border border-polar-700/70 hover:border-polar-700 text-frost-200 transition-colors"
        >
          Vehicles
        </button>
        <button
          type="button"
          onClick={() => selectPreset(['person'])}
          className="px-2 py-1 rounded bg-polar-950/60 border border-polar-700/70 hover:border-polar-700 text-frost-200 transition-colors"
        >
          People
        </button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-frost-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter classes..."
          className="w-full bg-polar-950/70 border border-polar-700/70 rounded-md pl-8 pr-3 py-1.5 text-xs text-frost-100 placeholder-frost-500 focus:outline-none focus:border-aurora/60"
        />
      </div>

      {/* Chips */}
      <div className="max-h-40 overflow-y-auto pr-1 flex flex-wrap gap-1">
        {filteredList.map((c) => {
          const isSelected = selectedClasses.includes(c.id);
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => toggleClass(c.id)}
              className={`px-2 py-1 rounded text-[11px] font-medium transition-colors border ${
                isSelected
                  ? 'bg-aurora text-polar-950 border-aurora font-semibold'
                  : 'bg-polar-950/60 text-frost-400 border-polar-700/70 hover:border-polar-700 hover:text-frost-200'
              }`}
            >
              {c.name}
            </button>
          );
        })}

        {filteredList.length === 0 && (
          <p className="text-[11px] text-frost-500 py-3 text-center w-full">
            No classes match "{search}"
          </p>
        )}
      </div>
    </div>
  );
}
