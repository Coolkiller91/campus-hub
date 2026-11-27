interface Props {
  code: number
}

/** 极简天气图标，跟随 currentColor */
export default function WeatherGlyph({ code }: Props) {
  const snowy = code >= 71 && code <= 86
  const rainy = code >= 51 && code <= 69 || code >= 80 && code <= 82 || code >= 95
  const cloudy = code >= 2

  if (!cloudy && !rainy && !snowy) {
    return (
      <svg className="glyph" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="4.3" />
        <path d="M12 3.2v2.1M12 18.7v2.1M3.2 12h2.1M18.7 12h2.1M5.8 5.8l1.5 1.5M16.7 16.7l1.5 1.5M18.2 5.8l-1.5 1.5M7.3 16.7l-1.5 1.5" />
      </svg>
    )
  }

  return (
    <svg className="glyph" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7.6 16.8h9.1a3.4 3.4 0 0 0 .4-6.77A5 5 0 0 0 7.2 11.1a3 3 0 0 0 .4 5.7Z" />
      {snowy && (
        <>
          <circle cx="9" cy="19.4" r="0.9" />
          <circle cx="12.4" cy="20.4" r="0.9" />
          <circle cx="15.8" cy="19.2" r="0.9" />
        </>
      )}
      {!snowy && rainy && (
        <>
          <path d="M9.4 19.2l-0.7 2M13 19.2l-0.7 2M16.6 19.2l-0.7 2" />
        </>
      )}
    </svg>
  )
}
