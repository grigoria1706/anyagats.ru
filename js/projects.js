/* =====================================================================
   ПОРТФОЛИО — проекты и треки. Редактируйте здесь, сайт соберётся сам.
   Порядок проектов здесь = порядок карточек в горизонтальной ленте.

   Поля проекта:
     kind   — маленькая подпись над карточкой
     title  — название проекта
     short  — короткое имя для плеера
     text   — 1–2 предложения
     image  — картинка (станет ч/б, цвет появляется при наведении)
     fit    — 'contain', чтобы картинка показывалась целиком (для обложек)
     cover  — 'soon': заглушка «скоро» вместо картинки
     video  — ссылка на видео: впишите между кавычками, и появится кнопка «Смотреть видео»
     links  — другие ссылки: { label: 'Название', url: 'https://…' }
     tracks — треки: { title, src } (remote: true — трек играет с чужого сайта)

   Новый трек: положите файл в audio/ и добавьте строку в tracks.
   Затем выполните  python3 tools/make-peaks.py  — нарисует волну.
   ===================================================================== */

window.PROJECTS = [
  {
    kind: 'Кино',
    title: 'Музыка для фильма в стиле бондианы',
    short: 'Бондиана',
    text: 'Шпионский саундтрек в духе классических фильмов о Джеймсе Бонде.',
    image: 'img/works/cinema.jpg',
    tracks: [
      { title: 'осторожно, опасность!', src: 'audio/att.mp3' },
      { title: 'bond',                  src: 'audio/bond.mp3' },
    ],
  },
  {
    kind: 'Московская консерватория',
    title: 'Pentagramon',
    short: 'Pentagramon',
    text: 'Композиции для Pentagramon — культурно-просветительского проекта Московской консерватории им. П. И. Чайковского, написанные в Фибоначчи-ступенчатом строе.',
    image: 'img/works/pent.jpeg',
    links: [{ label: 'Релиз на pentagramon.com', url: 'https://pentagramon.com/release/ann-gats/' }],
    tracks: [
      { title: 'timer',    remote: true, duration: 160, src: 'https://pentagramon.com/wp-content/uploads/2026/02/timer.mp3' },
      { title: 'fraction', remote: true, duration: 103, src: 'https://pentagramon.com/wp-content/uploads/2026/02/fraction.mp3' },
    ],
  },
  {
    kind: 'Анимация',
    title: 'Музыка для мультфильма',
    short: 'Мультфильм',
    text: 'Музыка с народными инструментами для анимационного фильма.',
    image: 'img/works/japan.jpg',
    video: '', // ← ссылка на мультфильм
    tracks: [
      { title: 'japan', src: 'audio/japan.mp3' },
    ],
  },
  {
    kind: 'Оркестр',
    title: 'Аранжировки',
    short: 'Аранжировки',
    text: 'Симфонические и эстрадные аранжировки для оркестра.',
    image: 'img/works/orchestra.jpg',
    tracks: [
      { title: 'fish',      src: 'audio/fish.mp3' },
      { title: 'jazz',      src: 'audio/jazz.mp3' },
      { title: 'orchestra', src: 'audio/orchestra.mp3' },
    ],
  },
  {
    kind: 'Игры',
    title: 'Музыка для игр',
    short: 'Игры',
    text: 'Музыка и аудиодизайн для игровых миров.',
    image: 'img/works/game.jpg',
    tracks: [
      { title: 'cherry grove', src: 'audio/cherry-grove.mp3' },
      { title: 'pixel dawn',   src: 'audio/pixel-dawn.mp3' },
    ],
  },
  {
    kind: 'Документальное кино',
    title: 'Кино об экстриме',
    short: 'Экстрим',
    text: 'Музыка для документального и спортивного кино.',
    image: 'img/works/extreme.jpg',
    video: '', // ← ссылка на ролик
    tracks: [
      { title: 'экстрим',   src: 'audio/extreme.mp3' },
      { title: 'rock',      src: 'audio/rock.mp3' },
      { title: 'rock film', src: 'audio/rock-film.mp3' },
    ],
  },
  {
    kind: 'Личная музыка',
    title: 'motilök',
    short: 'motilök',
    text: 'Мой сольный проект, где я выступаю как исполнитель. Релизы — на музыкальных площадках.',
    image: 'img/works/obl.jpg',
    fit: 'contain',
    links: [
      { label: 'Яндекс Музыка', url: 'https://music.yandex.ru/artist/21135148' },
      // замените на прямую ссылку на профиль в Spotify, когда она будет под рукой
      { label: 'Spotify',       url: 'https://open.spotify.com/search/motil%C3%B6k' },
      { label: 'Apple Music',   url: 'https://music.apple.com/ru/artist/motil%C3%B6k/1719219001' },
    ],
    tracks: [
      { title: 'tethys', src: 'audio/tethys.mp3' },
      { title: 'arc',    src: 'audio/arc.m4a' },
    ],
  },
  {
    kind: 'Театр',
    title: 'Музыка для спектакля «Маленький принц»',
    short: 'Маленький принц',
    text: 'Музыка сейчас в работе и скоро появится здесь.',
    cover: 'soon',
    tracks: [],
  },
];
