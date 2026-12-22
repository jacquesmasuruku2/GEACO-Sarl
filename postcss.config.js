import autoprefixer from 'autoprefixer'
import customProperties from 'postcss-custom-properties'

function splitSelectorList(selector) {
  const selectors = []
  let start = 0
  let parentheses = 0
  let brackets = 0

  for (let index = 0; index < selector.length; index += 1) {
    const character = selector[index]
    if (character === '(') parentheses += 1
    if (character === ')') parentheses -= 1
    if (character === '[') brackets += 1
    if (character === ']') brackets -= 1
    if (character === ',' && parentheses === 0 && brackets === 0) {
      selectors.push(selector.slice(start, index).trim())
      start = index + 1
    }
  }

  selectors.push(selector.slice(start).trim())
  return selectors
}

function expandIsSelector(selector) {
  const isStart = selector.indexOf(':is(')
  if (isStart === -1) return [selector]

  const openParen = isStart + 3
  let depth = 1
  let closeParen = openParen + 1

  for (; closeParen < selector.length && depth > 0; closeParen += 1) {
    if (selector[closeParen] === '(') depth += 1
    if (selector[closeParen] === ')') depth -= 1
  }

  if (depth !== 0) return [selector]

  const options = splitSelectorList(selector.slice(openParen + 1, closeParen - 1))
  const prefix = selector.slice(0, isStart)
  const suffix = selector.slice(closeParen)
  return options.flatMap((option) => expandIsSelector(`${prefix}${option}${suffix}`))
}

function legacyCssFallbacks() {
  return {
    postcssPlugin: 'legacy-css-fallbacks',
    Rule(rule) {
      if (!rule.selector.includes(':is(')) return

      rule.selector = splitSelectorList(rule.selector)
        .flatMap(expandIsSelector)
        .join(', ')
    },
    Declaration(declaration) {
      if (declaration.prop === 'display' && declaration.value === 'grid') {
        declaration.cloneBefore({ value: 'block' })
      }
      if (declaration.prop === 'display' && declaration.value === 'inline-grid') {
        declaration.cloneBefore({ value: 'inline-block' })
      }
      if (!/\b(?:clamp|min|max)\(/.test(declaration.value)) return

      const originalValue = declaration.value
      let fallbackValue = ''
      let cursor = 0

      while (cursor < originalValue.length) {
        const functions = ['clamp(', 'min(', 'max(']
        const nextFunction = functions
          .map((name) => ({ name, index: originalValue.indexOf(name, cursor) }))
          .filter(({ index }) => index !== -1)
          .sort((left, right) => left.index - right.index)[0]

        if (!nextFunction) {
          fallbackValue += originalValue.slice(cursor)
          break
        }

        const { name, index: functionStart } = nextFunction
        fallbackValue += originalValue.slice(cursor, functionStart)
        let depth = 1
        let argumentStart = functionStart + name.length
        let functionEnd = argumentStart
        const argumentsList = []

        for (; functionEnd < originalValue.length && depth > 0; functionEnd += 1) {
          const character = originalValue[functionEnd]
          if (character === '(') depth += 1
          if (character === ',' && depth === 1) {
            argumentsList.push(originalValue.slice(argumentStart, functionEnd).trim())
            argumentStart = functionEnd + 1
          }
          if (character === ')') {
            depth -= 1
            if (depth === 0) {
              argumentsList.push(originalValue.slice(argumentStart, functionEnd).trim())
            }
          }
        }

        if (depth !== 0 || argumentsList.length < 2) {
          fallbackValue += originalValue.slice(functionStart)
          break
        }

        let fallbackArgument = argumentsList[0]
        if (
          name === 'min(' &&
          declaration.prop === 'min-width' &&
          !/%|vw/.test(argumentsList[0]) &&
          /%|vw/.test(argumentsList[1])
        ) {
          fallbackArgument = argumentsList[1]
        }

        if (name === 'clamp(' && declaration.prop === 'font-size') {
          const remValue = fallbackArgument.match(/^(\d*\.?\d+)rem$/)
          if (remValue && Number(remValue[1]) < 0.75) fallbackArgument = '0.75rem'
        }

        fallbackValue += fallbackArgument
        cursor = functionEnd
      }

      if (fallbackValue !== originalValue) {
        if (declaration.prop === 'width' && /\bmin\(/.test(originalValue)) {
          declaration.cloneBefore({ prop: 'max-width', value: '100%' })
        }
        declaration.cloneBefore({ value: fallbackValue })
      }
    },
  }
}

export default {
  plugins: [
    customProperties({ preserve: true }),
    legacyCssFallbacks(),
    autoprefixer({
      grid: false,
      overrideBrowserslist: ['ie 11', 'chrome 45', 'firefox 40', 'safari 9'],
    }),
  ],
}
