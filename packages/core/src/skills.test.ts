import { describe, expect, it } from 'vitest'
import { skillRecipes } from './skills'

describe('skillRecipes', () => {
  it('exposes still-motion character video as a ready bounded recipe', () => {
    expect(skillRecipes).toContainEqual(expect.objectContaining({
      id: 'still-motion-character-video',
      availability: 'ready',
    }))
  })

  it('exposes Campaign video finalization as a ready bounded recipe', () => {
    expect(skillRecipes).toContainEqual(expect.objectContaining({
      id: 'finalize-campaign-video',
      availability: 'ready',
    }))
  })
})
