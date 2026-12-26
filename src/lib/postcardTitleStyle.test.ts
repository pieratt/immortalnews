/** @jest-environment node */

import { parsePostcardTitleTreatment } from './postcardTitleStyle'

describe('parsePostcardTitleTreatment', () => {
  it('keeps a plain title on the default bottom-left sans lockup', () => {
    expect(parsePostcardTitleTreatment('Summer mix')).toMatchObject({
      text: 'Summer mix',
      family: 'sans',
      size: 'large',
      place: 'bottom',
      align: 'left',
      stretch: false,
      ink: 'light',
    })
  })

  it('binds type notes to lockup placement and style', () => {
    expect(parsePostcardTitleTreatment(
      'Summer mix\nhuge stretched serif, centered, top, black',
    )).toMatchObject({
      text: 'Summer mix',
      family: 'serif',
      size: 'huge',
      place: 'top',
      align: 'center',
      stretch: true,
      ink: 'dark',
    })
  })

  it('reads a quoted title out of a one-line type prompt', () => {
    expect(parsePostcardTitleTreatment(
      '"Porch stack" small colorful sans in the middle',
    )).toMatchObject({
      text: 'Porch stack',
      family: 'sans',
      size: 'small',
      place: 'center',
      ink: 'color',
    })
  })

  it('binds a named color from the title-style field', () => {
    expect(parsePostcardTitleTreatment(
      'Plant Intelligence\nhuge elegant serif, centered, green',
    )).toMatchObject({
      text: 'Plant Intelligence',
      family: 'serif',
      size: 'huge',
      place: 'center',
      align: 'center',
      ink: 'custom',
      inkColor: '#2f9e44',
    })
  })

  it('treats centered alone as the middle of both axes', () => {
    expect(parsePostcardTitleTreatment('Plant Intelligence\ncentered')).toMatchObject({
      text: 'Plant Intelligence',
      place: 'center',
      align: 'center',
    })
  })
})
