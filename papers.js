/* CET Word Lab — annual exam-style paper sets.
 * These are original exam-style practice sets built from the site's word and
 * grammar banks, not official CET papers. The UI labels them accordingly.
 */
(function () {
  const YEARS = [
    { year: 2025, month: 6 },
    { year: 2024, month: 12 },
    { year: 2023, month: 6 },
    { year: 2022, month: 12 },
    { year: 2021, month: 6 },
  ];

  const seededShuffle = (list, seed) => {
    const arr = list.slice();
    let value = seed % 2147483647;
    if (value <= 0) value += 2147483646;
    const random = () => {
      value = (value * 16807) % 2147483647;
      return (value - 1) / 2147483646;
    };
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };

  const grammarPool = () => {
    const pool = [];
    (window.GRAMMAR_DATA || []).forEach((topic) => {
      topic.quiz.forEach((item) => {
        pool.push({
          section: "语法结构",
          stem: item.q,
          options: item.options,
          answer: item.answer,
          explain: item.explain,
          topic: topic.title,
        });
      });
    });
    return pool;
  };

  const buildPaper = (level, year, month) => {
    const words = window.CET_DATA[level].words;
    const seed = year * 10 + (level === "cet6" ? 7 : 3) + month;
    const pickedWords = seededShuffle(words, seed).slice(0, 7);
    const vocabQuestions = pickedWords.map((word, index) => {
      const distractors = seededShuffle(
        words.filter((item) => item.word !== word.word && item.meaning !== word.meaning),
        seed + index * 13
      ).slice(0, 3);
      const options = seededShuffle([word.meaning, ...distractors.map((item) => item.meaning)], seed + index);
      return {
        section: "词汇理解",
        stem: `The word “${word.word}” most probably means ______.`,
        options,
        answer: options.indexOf(word.meaning),
        explain: `${word.word} ${word.phonetic} ${word.pos} 表示“${word.meaning}”。例句：${word.example}`,
        word: word.word,
      };
    });

    const grammar = seededShuffle(grammarPool(), seed + 91).slice(0, 3);
    const questions = seededShuffle([...vocabQuestions, ...grammar], seed + 7);
    return {
      id: `${level}-${year}`,
      level,
      year,
      month,
      title: `${year}年${month}月 ${level === "cet4" ? "CET-4" : "CET-6"} 真题风格套卷`,
      minutes: 30,
      questions,
    };
  };

  window.PAPER_DATA = {
    cet4: YEARS.map(({ year, month }) => buildPaper("cet4", year, month)),
    cet6: YEARS.map(({ year, month }) => buildPaper("cet6", year, month)),
  };
})();
