import { describe, expect, it } from 'vitest'
import { skillRecipes } from './skills'

describe('skillRecipes', () => {
  it('exposes Campaign video finalization as a ready bounded recipe', () => {
    expect(skillRecipes).toContainEqual(expect.objectContaining({
      id: 'finalize-campaign-video',
      availability: 'ready',
    }))
  })
})
