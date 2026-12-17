import { render, screen } from '@testing-library/react'

import { ShareSuggestionList } from '@renderer/apps/drive/components/ShareSuggestionList'

describe('ShareSuggestionList', () => {
  it('shows the email address next to the name and alone when there is no name', () => {
    render(
      <ShareSuggestionList
        listId="list"
        suggestions={[
          { email: 'anna@example.com', name: 'Anna Rossi' },
          { email: 'luca@example.com', name: null }
        ]}
        activeIndex={0}
        optionId={(index) => `option-${index}`}
        onPick={() => undefined}
      />
    )

    const named = screen.getByTestId('share-suggestion-anna@example.com')
    expect(named).toHaveTextContent('Anna Rossi')
    expect(named).toHaveTextContent('anna@example.com')
    expect(screen.getByTestId('share-suggestion-luca@example.com')).toHaveTextContent(
      'luca@example.com'
    )
  })
})
