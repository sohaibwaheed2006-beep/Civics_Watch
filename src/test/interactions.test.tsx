/**
 * Buttons, menus and fields that move: hold to confirm, tabs, search, switch
 * and the like.
 */
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { HoldButton } from '@/components/ui/hold-button';
import { SelectMenu } from '@/components/ui/menu';
import { SearchExpand } from '@/components/ui/search-expand';
import { SkeletonHandoff } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Tabs } from '@/components/ui/tabs';
import { useListFilters } from '@/hooks/use-list-filters';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe('Hold to confirm', () => {
  const setup = () => {
    const onConfirm = vi.fn();
    render(<HoldButton onConfirm={onConfirm} duration={1000}>Delete report</HoldButton>);
    return { onConfirm, button: screen.getByRole('button') };
  };

  it('confirms only after the full hold', () => {
    const { onConfirm, button } = setup();
    fireEvent.pointerDown(button, { button: 0 });
    wait(900);
    expect(onConfirm).not.toHaveBeenCalled();
    wait(100);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('does nothing when let go early, and says what to do', () => {
    const { onConfirm, button } = setup();
    fireEvent.pointerDown(button, { button: 0 });
    wait(400);
    fireEvent.pointerUp(button);
    fireEvent.click(button);
    wait(2000);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(button).toHaveTextContent('Press and hold to confirm');
  });

  it('works with a held key and ignores key repeat', () => {
    const { onConfirm, button } = setup();
    fireEvent.keyDown(button, { key: 'Enter' });
    wait(500);
    fireEvent.keyDown(button, { key: 'Enter', repeat: true });
    wait(500);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('takes two presses from assistive tech, which cannot hold', () => {
    const { onConfirm, button } = setup();
    fireEvent.click(button);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(button).toHaveTextContent('Press again to confirm');
    fireEvent.click(button);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe('Switch', () => {
  it('reports the new value and squashes only on a change', () => {
    const Harness = () => {
      const [on, setOn] = useState(false);
      return <Switch checked={on} onChange={setOn} label="Active account" />;
    };
    const { container } = render(<Harness />);
    const thumb = container.querySelector('.switch-thumb');
    expect(thumb).toHaveAttribute('data-squash', 'false');
    fireEvent.click(screen.getByRole('switch', { name: 'Active account' }));
    expect(screen.getByRole('switch')).toBeChecked();
    expect(thumb).toHaveAttribute('data-squash', 'true');
  });
});

describe('Tabs', () => {
  it('moves with the arrow keys and wraps around', () => {
    const Harness = () => {
      const [value, setValue] = useState<'day' | 'week' | 'month'>('day');
      return (
        <Tabs
          label="Range"
          value={value}
          onChange={setValue}
          items={[
            { value: 'day', label: 'Day' },
            { value: 'week', label: 'Week' },
            { value: 'month', label: 'Month' },
          ]}
        />
      );
    };
    render(<Harness />);
    const group = screen.getByRole('radiogroup', { name: 'Range' });
    fireEvent.keyDown(group, { key: 'ArrowRight' });
    expect(screen.getByRole('radio', { name: 'Week' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Week' })).toHaveFocus();
    fireEvent.keyDown(group, { key: 'End' });
    fireEvent.keyDown(group, { key: 'ArrowRight' });
    expect(screen.getByRole('radio', { name: 'Day' })).toBeChecked();
  });
});

describe('Menu', () => {
  it('opens, picks an option, closes and hands focus back', () => {
    const onChange = vi.fn();
    render(
      <SelectMenu
        label="Status"
        value="all"
        neutralValue="all"
        onChange={onChange}
        options={[{ value: 'all', label: 'Any status' }, { value: 'resolved', label: 'Resolved' }]}
      />
    );
    const trigger = screen.getByRole('button', { name: 'Status: Any status' });
    fireEvent.click(trigger);
    expect(screen.getByRole('listbox').style.getPropertyValue('--origin')).not.toBe('');
    fireEvent.click(screen.getByRole('option', { name: 'Resolved' }));
    expect(onChange).toHaveBeenCalledWith('resolved');
    wait(200);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('closes on Escape without choosing', () => {
    const onChange = vi.fn();
    render(
      <SelectMenu label="Status" value="a" onChange={onChange} options={[{ value: 'a', label: 'A' }]} />
    );
    fireEvent.click(screen.getByRole('button'));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    wait(200);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('Expanding search', () => {
  const Harness = () => {
    const [value, setValue] = useState('');
    return <SearchExpand value={value} onChange={setValue} label="Search reports" shortcut />;
  };

  it('opens from the icon and from the slash key', () => {
    render(<Harness />);
    const button = screen.getByRole('button', { name: 'Search reports' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    fireEvent.keyDown(document.body, { key: '/' });
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('textbox')).toHaveFocus();
  });

  it('stays open while it holds a query, and Escape clears it', () => {
    render(<Harness />);
    const button = screen.getByRole('button', { name: 'Search reports' });
    fireEvent.click(button);
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'pothole' } });
    fireEvent.blur(input);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input).toHaveValue('');
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('Skeleton handoff', () => {
  const Harness = ({ loading }: { loading: boolean }) => (
    <SkeletonHandoff loading={loading} skeleton={<div data-testid="skeleton" />}>
      <p>Loaded</p>
    </SkeletonHandoff>
  );

  it('overlaps the skeleton and the content, then removes the skeleton', () => {
    const { rerender } = render(<Harness loading />);
    expect(screen.queryByText('Loaded')).not.toBeInTheDocument();
    rerender(<Harness loading={false} />);
    expect(screen.getByText('Loaded')).toBeInTheDocument();
    expect(screen.getByTestId('skeleton')).toBeInTheDocument();
    wait(300);
    expect(screen.queryByTestId('skeleton')).not.toBeInTheDocument();
  });

  it('shows cached content straight away', () => {
    render(<Harness loading={false} />);
    expect(screen.getByText('Loaded')).toBeInTheDocument();
    expect(screen.queryByTestId('skeleton')).not.toBeInTheDocument();
  });
});

describe('List filters in the address bar', () => {
  const Probe = () => {
    const { filters, update, setSearchText, reset, active } = useListFilters();
    return (
      <>
        <output data-testid="url">{useLocation().search}</output>
        <output data-testid="filters">{JSON.stringify({ ...filters, active })}</output>
        <button onClick={() => update({ status: 'resolved' })}>resolved</button>
        <button onClick={() => setSearchText(' drain ')}>type</button>
        <button onClick={reset}>reset</button>
      </>
    );
  };
  const show = (url: string) =>
    render(<MemoryRouter initialEntries={[url]}><Probe /></MemoryRouter>);
  const filters = () => JSON.parse(screen.getByTestId('filters').textContent ?? '{}');

  it('reads known values and ignores junk', () => {
    show('/reports?status=resolved&category=nonsense&page=-4&sort=oldest');
    expect(filters()).toMatchObject({ status: 'resolved', category: 'all', page: 1, sort: 'oldest', active: true });
  });

  it('goes back to page one when a filter changes', () => {
    show('/reports?page=3');
    expect(filters().page).toBe(3);
    fireEvent.click(screen.getByText('resolved'));
    expect(screen.getByTestId('url')).toHaveTextContent('?status=resolved');
    expect(filters().page).toBe(1);
  });

  it('waits for typing to settle, then resets cleanly', () => {
    show('/reports');
    fireEvent.click(screen.getByText('type'));
    expect(filters().search).toBe('');
    wait(320);
    expect(filters().search).toBe('drain');
    fireEvent.click(screen.getByText('reset'));
    expect(filters().active).toBe(false);
  });
});
