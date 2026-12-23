import {
  Button,
  ListBox,
  ListBoxItem,
  Popover,
  Select,
  SelectValue,
  ToggleButton,
  Tooltip,
  TooltipTrigger,
} from 'react-aria-components';
import { Check, ChevronDown } from 'lucide-react';

export interface FilterOption {
  value: string;
  label: string;
  count?: number;
}

interface FilterSelectProps {
  label: string;
  value: string;
  options: FilterOption[];
  onChange: (value: string) => void;
}

/** One filter in the library bar: a label, the current value, and a listbox. */
export function FilterSelect({ label, value, options, onChange }: FilterSelectProps) {
  return (
    <Select
      className="f-select"
      aria-label={label}
      selectedKey={value}
      onSelectionChange={(key) => onChange(String(key))}
    >
      <Button className="f-chip">
        <span className="f-chip-key">{label}</span>
        <SelectValue className="f-chip-value" />
        <ChevronDown size={14} aria-hidden="true" className="f-chip-icon" />
      </Button>
      <Popover className="f-popover" offset={6}>
        <ListBox className="f-listbox">
          {options.map((option) => (
            <ListBoxItem key={option.value} id={option.value} textValue={option.label} className="f-option">
              {({ isSelected }) => (
                <>
                  <span className="f-option-check">{isSelected && <Check size={13} aria-hidden="true" />}</span>
                  <span className="f-option-label">{option.label}</span>
                  {typeof option.count === 'number' && <span className="f-option-count num">{option.count}</span>}
                </>
              )}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </Select>
  );
}

/** The "To sort" filter: a pressed chip with a live count. */
export function FilterToggle({
  label,
  count,
  selected,
  onChange,
}: {
  label: string;
  count: number;
  selected: boolean;
  onChange: (selected: boolean) => void;
}) {
  return (
    <TooltipTrigger delay={600}>
      <ToggleButton className="f-chip f-toggle" isSelected={selected} onChange={onChange}>
        <span className="f-toggle-dot" aria-hidden="true" />
        <span>{label}</span>
        <span className="f-option-count num">{count}</span>
      </ToggleButton>
      <Tooltip className="tooltip" offset={8}>
        Screenshots in your folder that are not saved yet
      </Tooltip>
    </TooltipTrigger>
  );
}
