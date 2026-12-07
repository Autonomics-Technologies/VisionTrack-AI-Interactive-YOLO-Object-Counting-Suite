import React, { useState, useMemo } from 'react';
import { Filter, Search, CheckSquare, Square, Check, Layers } from 'lucide-react';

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

  const selectAll = () => {
    onSelectionChange(classList.map(c => c.id));
  };

  const clearAll = () => {
    onSelectionChange([]);
  };

  const selectPreset = (names) => {
    const ids = classList
      .filter(c => names.some(n => c.name.toLowerCase().includes(n)))
      .map(c => c.id);
    onSelectionChange(ids);
  };

  const isAllSelected = selectedClasses.length === classList.length && classList.length > 0;

  return (
    <div className="bg-slate-900/80 rounded-2xl border border-slate-800 p-5 shadow-xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <Filter className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-semibold text-sm text-slate-100">2. Target Classes Taxonomy</h3>
            <p className="text-xs text-slate-400">
              {selectedClasses.length === 0
                ? "No classes selected (tracking disabled)"
                : selectedClasses.length === classList.length
                ? `Tracking all ${classList.length} classes`
                : `Tracking ${selectedClasses.length} of ${classList.length} classes`}
            </p>
          </div>
        </div>

        {/* Quick actions */}
        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={isAllSelected ? clearAll : selectAll}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium transition-colors"
          >
            {isAllSelected ? 'Deselect All' : 'Select All'}
          </button>
          <button
            type="button"
            onClick={() => selectPreset(['car', 'truck', 'bus', 'motorcycle', 'bicycle'])}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium transition-colors"
          >
            Vehicles
          </button>
          <button
            type="button"
            onClick={() => selectPreset(['person'])}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium transition-colors"
          >
            Pedestrians
          </button>
        </div>
      </div>

      {/* Search Input */}
      <div className="relative mb-3">
        <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter classes (e.g. car, person, bottle)..."
          className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500/60 focus:ring-1 focus:ring-indigo-500/30"
        />
      </div>

      {/* Class Tag Chips Grid */}
      <div className="max-h-44 overflow-y-auto pr-1 flex flex-wrap gap-1.5">
        {filteredList.map((c) => {
          const isSelected = selectedClasses.includes(c.id);
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => toggleClass(c.id)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                isSelected
                  ? 'bg-indigo-600/30 border border-indigo-500 text-indigo-200 shadow-sm shadow-indigo-500/20'
                  : 'bg-slate-800/40 border border-slate-700/60 text-slate-400 hover:border-slate-600 hover:text-slate-300'
              }`}
            >
              <span className={`w-3.5 h-3.5 rounded flex items-center justify-center text-[10px] ${
                isSelected ? 'bg-indigo-500 text-white' : 'border border-slate-600'
              }`}>
                {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
              </span>
              <span>{c.name}</span>
              <span className="text-[10px] opacity-40 font-mono">#{c.id}</span>
            </button>
          );
        })}

        {filteredList.length === 0 && (
          <p className="text-xs text-slate-500 py-4 text-center w-full">
            No classes match "{search}"
          </p>
        )}
      </div>
    </div>
  );
}

