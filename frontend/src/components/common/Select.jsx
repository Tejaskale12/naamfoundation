import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';

// The same sizes as the phone styles in index.css
const phone = window.matchMedia('(max-width: 639px), (max-height: 500px) and (pointer: coarse)');
const watchPhone = (changed) => {
  phone.addEventListener('change', changed);
  return () => phone.removeEventListener('change', changed);
};

const EDGE = 8; // free space between the list and the side of the screen

// Next to the field, on the side with more room, and never wider or taller than the screen
function placeList(field) {
  const box = field.getBoundingClientRect();
  const width = Math.min(Math.max(box.width, 240), window.innerWidth - EDGE * 2);
  const left = Math.max(EDGE, Math.min(box.left, window.innerWidth - EDGE - width));
  const below = window.innerHeight - box.bottom - EDGE - 4;
  const above = box.top - EDGE - 4;
  const room = (space) => Math.max(120, Math.min(space, 420));
  return below >= 220 || below >= above
    ? { width, left, top: Math.min(box.bottom + 4, window.innerHeight - EDGE - 120), maxHeight: room(below) }
    : { width, left, bottom: Math.min(window.innerHeight - box.top + 4, window.innerHeight - EDGE - 120), maxHeight: room(above) };
}

function OptionList({ field, select, onChoose, onClose }) {
  const list = useRef(null);
  const [options] = useState(() => [...select.options].map((o) => ({ value: o.value, text: o.text, disabled: o.disabled })));
  const [active, setActive] = useState(Math.max(0, select.selectedIndex));
  const [place, setPlace] = useState(() => placeList(field));
  const [label] = useState(() => {
    const element = select.labels?.[0];
    return select.getAttribute('aria-label') || (element?.htmlFor ? element : element?.firstChild)?.textContent || 'Choose';
  });

  useLayoutEffect(() => { list.current.focus({ preventScroll: true }); }, []);
  // The { } are needed: new browsers return a Promise here, and React would call it as a function and stop the page
  useLayoutEffect(() => { list.current.children[active]?.scrollIntoView({ block: 'nearest' }); }, [active]);

  // The page can move, the phone can be turned, or its address bar can hide: the list stays with its field
  useEffect(() => {
    const follow = (event) => {
      if (event.target === list.current) return;
      const box = field.getBoundingClientRect();
      if (box.bottom < 0 || box.top > window.innerHeight) onClose();
      else setPlace(placeList(field));
    };
    window.addEventListener('scroll', follow, true);
    window.addEventListener('resize', follow);
    return () => {
      window.removeEventListener('scroll', follow, true);
      window.removeEventListener('resize', follow);
    };
  }, [field, onClose]);

  const move = (from, step) => {
    for (let i = from; i >= 0 && i < options.length; i += step) {
      if (!options[i].disabled) return setActive(i);
    }
    return undefined;
  };

  const onKeyDown = (event) => {
    event.stopPropagation(); // Escape closes only this list, not the window behind it
    const act = {
      ArrowDown: () => move(active + 1, 1),
      ArrowUp: () => move(active - 1, -1),
      Home: () => move(0, 1),
      End: () => move(options.length - 1, -1),
      Enter: () => onChoose(options[active]),
      ' ': () => onChoose(options[active]),
      Escape: onClose,
      Tab: onClose,
    }[event.key];
    if (act) {
      event.preventDefault();
      act();
    }
  };

  return createPortal(
    // The clicks stay here: React would also give them to the field below
    <div className="no-print fixed inset-0 z-[1350]" onClick={(e) => { e.stopPropagation(); onClose(); }} onMouseDown={(e) => e.stopPropagation()}>
      <ul
        ref={list}
        role="listbox"
        tabIndex={-1}
        aria-label={label}
        aria-activedescendant={`option-${active}`}
        onKeyDown={onKeyDown}
        onClick={(e) => e.stopPropagation()}
        style={place}
        className="fixed overflow-y-auto overscroll-contain rounded-xl border border-naam-border bg-white py-1 text-slate-900 shadow-2xl focus:outline-none"
      >
        {options.map((option, index) => (
          <li
            key={option.value}
            id={`option-${index}`}
            role="option"
            aria-selected={index === select.selectedIndex}
            aria-disabled={option.disabled || undefined}
            onClick={() => onChoose(option)}
            className={`flex min-h-[44px] items-center justify-between gap-2 px-3 py-2 text-sm font-medium leading-snug ${option.disabled ? 'text-slate-400' : 'cursor-pointer'} ${index === select.selectedIndex ? 'bg-naam-green/10 font-bold text-naam-green' : ''} ${index === active && index !== select.selectedIndex ? 'bg-slate-100' : ''}`}
          >
            <span className="min-w-0 [overflow-wrap:anywhere]">{option.text}</span>
            {index === select.selectedIndex && <Check className="h-4 w-4 shrink-0" />}
          </li>
        ))}
      </ul>
    </div>,
    document.body,
  );
}

// Use it exactly like <select>. On a big screen it is the normal one of the browser.
// On a phone the browser makes the open list as wide as its longest line, also outside the screen,
// so there the list is our own: as wide as the field, and long lines continue on the next line.
export default function Select({ className = '', children, ...props }) {
  const isPhone = useSyncExternalStore(watchPhone, () => phone.matches);
  const [isOpen, setIsOpen] = useState(false);
  const field = useRef(null);
  const select = useRef(null);

  const close = useRef(() => {
    setIsOpen(false);
    select.current?.focus({ preventScroll: true });
  }).current;

  const open = (event) => {
    event.preventDefault();
    if (!props.disabled) setIsOpen(true);
  };

  const choose = (option) => {
    if (option.disabled) return;
    close();
    // The records can change while the list is open
    const stillThere = [...select.current.options].some((o) => o.value === option.value && !o.disabled);
    if (stillThere && option.value !== select.current.value) props.onChange({ target: { value: option.value } });
  };

  const onKeyDown = (event) => {
    if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(event.key)) open(event);
  };

  return (
    <span ref={field} className={`flex min-w-0 max-w-full ${/\bw-auto\b/.test(className) ? 'w-auto' : 'w-full'}`} onClick={isPhone ? open : undefined}>
      <select
        {...props}
        ref={select}
        className={`${className} min-w-0 max-w-full ${isPhone ? 'pointer-events-none' : ''}`}
        {...(isPhone && { onKeyDown, onMouseDown: open, 'aria-haspopup': 'listbox', 'aria-expanded': isOpen })}
      >
        {children}
      </select>
      {isPhone && isOpen && <OptionList field={field.current} select={select.current} onChoose={choose} onClose={close} />}
    </span>
  );
}
