/** Verified against the cited PDF, retaining wording, punctuation, and capitalization. */
export const source = {
  id: 'think-and-grow-rich-1937-2007-reproduction',
  edition: '1937 text · 2007 free digital eBook reproduction',
  url: 'https://dl.icdst.org/pdfs/files3/92e54ffb509e84dfa882ad3835e05a33.pdf',
  rights: 'The reproduction identifies the 1937 text as public domain and permits educational excerpts.',
  passages: [
    { id: 'desire-method', printedPage: 31, pdfPage: 35, text: 'The method by which DESIRE for riches can be transmuted into its financial equivalent, consists of six definite, practical steps, viz:' },
    { id: 'desire-first', printedPage: 31, pdfPage: 35, text: 'First. Fix in your mind the exact amount of money you desire. It is not sufficient merely to say "I want plenty of money." Be definite as to the amount.' },
    { id: 'desire-second', printedPage: 31, pdfPage: 35, text: 'Second. Determine exactly what you intend to give in return for the money you desire.' },
    { id: 'desire-third', printedPage: 31, pdfPage: 35, text: 'Third. Establish a definite date when you intend to possess the money you desire.' },
    { id: 'desire-fourth', printedPage: 32, pdfPage: 36, text: 'Fourth. Create a definite plan for carrying out your desire, and begin at once, whether you are ready or not, to put this plan into action.' },
    { id: 'desire-fifth', printedPage: 32, pdfPage: 36, text: 'Fifth. Write out a clear, concise statement of the amount of money you intend to acquire, name the time limit for its acquisition, state what you intend to give in return for the money, and describe clearly the plan through which you intend to accumulate it.' },
    { id: 'desire-sixth', printedPage: 32, pdfPage: 36, text: 'Sixth. Read your written statement aloud, twice daily, once just before retiring at night, and once after arising in the morning. AS YOU READ— SEE AND FEEL AND BELIEVE YOURSELF ALREADY IN POSSESSION OF THE MONEY.' },
    { id: 'desire-to-be-and-do', printedPage: 35, pdfPage: 39, text: 'A BURNING DESIRE TO BE, AND TO DO is the starting point from which the dreamer must take off.' },
    { id: 'desire-wishing', printedPage: 37, pdfPage: 41, text: 'There is a difference between WISHING for a thing and being READY to receive it. No one is ready for a thing, until he believes he can acquire it.' }
  ]
};
export const passage = id => source.passages.find(item => item.id === id);
export const sourceReference = item => `Desire · p. ${item.printedPage} · ${source.edition}`;
