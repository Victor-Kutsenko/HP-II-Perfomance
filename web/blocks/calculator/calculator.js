// Keep decimal input exact until the final division, including conversions from l and kg.
const calculator = (() => {
  const integers = new Intl.NumberFormat('ru-RU');

  function parse(input) {
    const value = input.trim();
    if (!/^(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[.,]\d+)?$/.test(value)) return null;
    const clean = value.replace(/\s/g, '').replace(',', '.');
    // Bound pasted input before raising a BigInt to the number of decimal places.
    if (clean.length > 340) return null;
    const { digits, scale } = decimal(clean);
    if (digits === 0n || digits > BigInt(Number.MAX_SAFE_INTEGER) * scale) return null;
    return clean.includes('.') ? clean.replace(/0+$/, '').replace(/\.$/, '') : clean;
  }

  function format(value) {
    const [whole, fraction] = String(value).split('.');
    return integers.format(BigInt(whole)) + (fraction ? ',' + fraction : '');
  }

  function decimal(value) {
    const [whole, fraction = ''] = String(value).split('.');
    return { digits: BigInt(whole + fraction), scale: 10n ** BigInt(fraction.length) };
  }

  function decimalText(digits, scale) {
    const places = String(scale).length - 1;
    const fraction = String(digits % scale).padStart(places, '0').replace(/0+$/, '');
    return String(digits / scale) + (fraction ? '.' + fraction : '');
  }

  function sum(quantities) {
    const parts = quantities.map(decimal);
    const scale = parts.reduce((max, part) => part.scale > max ? part.scale : max, 1n);
    const total = parts.reduce((n, part) => n + part.digits * (scale / part.scale), 0n);
    return decimalText(total, scale);
  }

  function outsideRange(target, multiplier, min, max) {
    const { digits, scale } = decimal(target);
    const amount = digits * BigInt(multiplier);
    return amount < BigInt(min) * scale || amount > BigInt(max) * scale;
  }

  // Only for premixes, where every component contributes to the requested volume.
  function shortfall(target, multiplier, amounts) {
    if (amounts.some(dose => dose.below)) return null;
    const requested = decimal(target);
    const displayed = decimal(sum(amounts.map(dose => dose.value)));
    const difference = requested.digits * BigInt(multiplier) * displayed.scale
      - displayed.digits * requested.scale;
    return format(decimalText(difference, requested.scale * displayed.scale));
  }

  function warning(range, amounts) {
    const small = amounts.some(dose => dose.below)
      ? 'Знак «<» означает, что доза слишком мала для точного отображения. Попробуй увеличить партию.' : '';
    return [range, small].filter(Boolean).join(' ');
  }

  function countText(numerator, denominator) {
    const whole = numerator / denominator;
    const remainder = numerator % denominator;
    if (!remainder) return integers.format(whole);
    let a = denominator, b = remainder;
    while (b) [a, b] = [b, a % b];
    return (whole ? integers.format(whole) + ' ' : '') + (remainder / a) + '/' + (denominator / a);
  }

  function scale(quantity, target, original, multiplier = 1, unit = 'мл') {
    const q = decimal(quantity);
    const t = decimal(target);
    const y = decimal(original);
    const numerator = q.digits * t.digits * y.scale * BigInt(multiplier);
    const denominator = q.scale * t.scale * y.digits;
    const fractional = numerator % denominator !== 0n;
    if (unit !== 'г' && unit !== 'мл') {
      return { text: countText(numerator, denominator), fractional, unit, numerator, denominator };
    }
    const precision = unit === 'г' && q.scale > 10n ? q.scale : 10n;
    const truncated = numerator * precision / denominator;
    const value = decimalText(truncated || 1n, precision);
    const text = (truncated ? '' : '< ') + format(value);
    return { text, fractional, unit, value, below: !truncated };
  }

  // Sum the displayed doses. A sub-resolution amount remains an upper bound.
  function totals(amounts) {
    const groups = new Map();
    for (const dose of amounts) {
      const unit = dose.unit === 'капель' ? 'капли' : dose.unit;
      if (!groups.has(unit)) groups.set(unit, []);
      groups.get(unit).push(dose);
    }
    return Array.from(groups, ([unit, doses]) => {
      if (unit === 'мл' || unit === 'г') {
        const total = sum(doses.map(dose => dose.value));
        return (doses.some(dose => dose.below) ? '< ' : '') + format(total) + ' ' + unit;
      }
      let n = 0n, d = 1n;
      for (const dose of doses) {
        n = n * dose.denominator + dose.numerator * d;
        d *= dose.denominator;
      }
      const label = { 'капли': 'кап.', 'дэша': 'дэш.', 'палочки': 'пал.' }[unit] || unit;
      return countText(n, d) + ' ' + label;
    }).join(' · ');
  }

  function read(input) {
    const value = parse(input.value);
    input.setAttribute('aria-invalid', String(value === null));
    return value;
  }

  function bindUnit(input, unit) {
    let previous = unit.value;
    function convert() {
      if (previous === unit.value) return;
      const value = parse(input.value);
      if (value) {
        const { digits, scale } = decimal(value);
        const converted = decimalText(digits * BigInt(previous), scale * BigInt(unit.value));
        // Keep the original value and unit if conversion would exceed the input limits.
        if (!parse(converted)) {
          unit.value = previous;
          return;
        }
        input.value = converted.replace('.', ',');
      }
      previous = unit.value;
    }
    unit.addEventListener('input', convert);
    unit.addEventListener('change', convert);
  }

  return { parse, read, format, scale, sum, totals, bindUnit, outsideRange, shortfall, warning };
})();
