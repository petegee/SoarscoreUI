// The shared inline confirm step (engineering-rigour.md WI-3).

import { MantineProvider } from '@mantine/core'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { InlineConfirm, InlineConfirmRow } from './InlineConfirm'

const renderUi = (ui: ReactNode) => render(<MantineProvider env="test">{ui}</MantineProvider>)

describe('InlineConfirm', () => {
  it("can't be cancelled once the command is on its way", () => {
    renderUi(
      <InlineConfirm title="Link it?" confirm={{ label: 'Yes' }} pending onCancel={vi.fn()}>
        This can't be undone.
      </InlineConfirm>,
    )
    expect(screen.getByRole('button', { name: 'No' })).toBeDisabled()
  })

  it('is a named group with the consequence, its failures, and Yes and No', async () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    renderUi(
      <InlineConfirm
        title="Complete Round 2?"
        errors={[false, 'SoarScore refused.', undefined]}
        confirm={{ label: 'Yes, complete' }}
        pending={false}
        onConfirm={onConfirm}
        onCancel={onCancel}
      >
        No new pilots can be entered.
      </InlineConfirm>,
    )
    const panel = screen.getByRole('group', { name: 'Complete Round 2?' })
    expect(within(panel).getByText('No new pilots can be entered.')).toBeInTheDocument()
    expect(
      within(panel)
        .getAllByRole('alert')
        .map((alert) => alert.textContent),
    ).toEqual(['SoarScore refused.'])
    await userEvent.click(within(panel).getByRole('button', { name: 'Yes, complete' }))
    await userEvent.click(within(panel).getByRole('button', { name: 'No' }))
    expect(onConfirm).toHaveBeenCalledOnce()
    expect(onCancel).toHaveBeenCalledOnce()
  })

  it('submits its form from Yes, and stays disabled until it may', async () => {
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault())
    const { rerender } = renderUi(
      <form onSubmit={onSubmit}>
        <InlineConfirm
          title="Reject?"
          confirm={{ label: 'Reject the draw' }}
          cancelLabel="Keep it"
          submit
          disabled
          pending={false}
          onCancel={() => {}}
        >
          Why
        </InlineConfirm>
      </form>,
    )
    expect(screen.getByRole('button', { name: 'Reject the draw' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Keep it' })).toBeEnabled()
    rerender(
      <MantineProvider env="test">
        <form onSubmit={onSubmit}>
          <InlineConfirm
            title="Reject?"
            confirm={{ label: 'Reject the draw' }}
            submit
            pending={false}
            onCancel={() => {}}
          >
            Why
          </InlineConfirm>
        </form>
      </MantineProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Reject the draw' }))
    expect(onSubmit).toHaveBeenCalledOnce()
  })
})

describe('InlineConfirmRow', () => {
  function Row({
    onConfirm,
    error,
    trigger = true,
  }: {
    onConfirm: (close: () => void) => void
    error?: string
    trigger?: boolean
  }) {
    return (
      <div role="list">
        <InlineConfirmRow
          label="Tama"
          trigger={trigger ? { label: 'Withdraw', ariaLabel: 'Withdraw Tama' } : undefined}
          question="Withdraw Tama from this competition?"
          confirm={{ label: 'Yes, withdraw', ariaLabel: 'Yes, withdraw Tama' }}
          pending={false}
          error={error}
          onConfirm={onConfirm}
        >
          Tama
        </InlineConfirmRow>
      </div>
    )
  }

  it('asks in place, and No steps back without sending', async () => {
    const onConfirm = vi.fn()
    renderUi(<Row onConfirm={onConfirm} />)
    const row = screen.getByRole('listitem', { name: 'Tama' })
    await userEvent.click(within(row).getByRole('button', { name: 'Withdraw Tama' }))
    expect(within(row).getByText('Withdraw Tama from this competition?')).toBeInTheDocument()
    expect(within(row).queryByRole('button', { name: 'Withdraw Tama' })).not.toBeInTheDocument()
    await userEvent.click(within(row).getByRole('button', { name: 'No' }))
    expect(onConfirm).not.toHaveBeenCalled()
    expect(within(row).getByRole('button', { name: 'Withdraw Tama' })).toBeInTheDocument()
    expect(within(row).queryByText('Withdraw Tama from this competition?')).not.toBeInTheDocument()
  })

  it('closes once the command succeeds', async () => {
    renderUi(<Row onConfirm={(close) => close()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Withdraw Tama' }))
    await userEvent.click(screen.getByRole('button', { name: 'Yes, withdraw Tama' }))
    expect(screen.getByRole('button', { name: 'Withdraw Tama' })).toBeInTheDocument()
  })

  it('shows a failure in place of the question, and keeps Yes for a retry', async () => {
    renderUi(<Row onConfirm={() => {}} error="Only organisers can do this." />)
    await userEvent.click(screen.getByRole('button', { name: 'Withdraw Tama' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Only organisers can do this.')
    expect(screen.queryByText('Withdraw Tama from this competition?')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Yes, withdraw Tama' })).toBeInTheDocument()
  })

  it('offers no action without a trigger', () => {
    renderUi(<Row onConfirm={() => {}} trigger={false} />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
