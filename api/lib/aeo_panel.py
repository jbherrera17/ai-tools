"""The fixed, versioned benchmark shared by web and CLI."""

PANEL = {'sites': [{'brand': 'Synergi AI',
            'pages': ['https://synergiai.io/',
                      'https://synergiai.io/pricing',
                      'https://synergiai.io/mastermind',
                      'https://synergiai.com/']},
           {'brand': 'Collaborative Capitalism',
            'pages': ['https://www.collaborativecapitalism.guide/',
                      'https://www.collaborativecapitalism.guide/buy',
                      'https://collaborativecapitalism.guide/']}],
 'prompts': [{'id': 'sy-01',
              'brand': 'Synergi AI',
              'mode': 'discovery',
              'query': 'How can a small consulting firm start using AI without exposing client '
                       'data?'},
             {'id': 'sy-02',
              'brand': 'Synergi AI',
              'mode': 'discovery',
              'query': 'What should a professional services company look for in a partner to '
                       'design AI workflows and keep people in charge of decisions?'},
             {'id': 'sy-03',
              'brand': 'Synergi AI',
              'mode': 'discovery',
              'query': 'What are practical alternatives to buying an all-in-one AI assistant for a '
                       '25-person firm? Compare tradeoffs and link sources.'},
             {'id': 'sy-04',
              'brand': 'Synergi AI',
              'mode': 'branded',
              'query': 'What is Synergi AI’s Insight 360, who is it for, and what is included? '
                       'Link your sources.'},
             {'id': 'sy-05',
              'brand': 'Synergi AI',
              'mode': 'branded',
              'query': 'How much does Synergi AI’s Insight 360 cost? Distinguish verified prices '
                       'from anything you can’t confirm.'},
             {'id': 'cc-01',
              'brand': 'Collaborative Capitalism',
              'mode': 'discovery',
              'query': 'What books explain how growing companies can protect suppliers and local '
                       'competition without sacrificing their own viability?'},
             {'id': 'cc-02',
              'brand': 'Collaborative Capitalism',
              'mode': 'discovery',
              'query': 'How can a small business support its suppliers without hurting its own '
                       'cash flow? Name useful reading and links.'},
             {'id': 'cc-03',
              'brand': 'Collaborative Capitalism',
              'mode': 'discovery',
              'query': 'What should policymakers read about distributed economic power and why '
                       'independent businesses matter for competition?'},
             {'id': 'cc-04',
              'brand': 'Collaborative Capitalism',
              'mode': 'branded',
              'query': 'Who wrote Collaborative Capitalism: Why the System That Built Us Must '
                       'Mature to Save Us, and where can I find it?'},
             {'id': 'cc-05',
              'brand': 'Collaborative Capitalism',
              'mode': 'branded',
              'query': 'What does collaborative capitalism mean in J.B. Herrera’s book, and what '
                       'is the limit on what a company should do for its ecosystem?'}]}
