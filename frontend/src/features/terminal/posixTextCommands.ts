import { t as translate } from '../../i18n/index.ts';
import { type Details, file, count, pattern } from './posixArguments';

export const textCommands = {
  cat(): Details {
    return {
      get synopsis() {
        return translate('terminal:catUFile');
      },
      examples: ['cat config.conf'],
      options: [['-u', translate('terminal:writeDataAsSoonAsItIsRead')]],
      operands: [file],
    };
  },
  head(): Details {
    return {
      get synopsis() {
        return translate('terminal:headNLinesFile');
      },
      examples: ['head -n 20 app.log'],
      options: [['-n', translate('terminal:specifyNumberOfInitialLines'), count]],
      operands: [file],
    };
  },
  tail(): Details {
    return {
      get synopsis() {
        return translate('terminal:tailFCBytesNLinesFile');
      },
      examples: ['tail -n 100 app.log', 'tail -f app.log'],
      options: [
        ['-f', translate('terminal:continueReadingAppendedContent')],
        ['-c', translate('terminal:selectTrailingContentByBytes'), count, ['-c', '-n']],
        ['-n', translate('terminal:selectTrailingContentByLines'), count, ['-c', '-n']],
      ],
      operands: [file],
    };
  },
  grep(): Details {
    return {
      get synopsis() {
        return translate('terminal:grepOptionsPatternFile');
      },
      examples: ["grep -n 'ERROR' app.log", "grep -E 'warn|error' app.log"],
      options: [
        ['-E', translate('terminal:useExtendedRegularExpressions'), undefined, ['-E', '-F']],
        ['-F', translate('terminal:matchFixedText'), undefined, ['-E', '-F']],
        ['-e', translate('terminal:addAMatchingPattern'), pattern],
        ['-f', translate('terminal:readPatternsFromAFile'), file],
        ['-c', translate('terminal:outputMatchingLineCountsOnly')],
        ['-i', translate('terminal:ignoreCase')],
        ['-l', translate('terminal:listMatchingFilenamesOnly')],
        ['-n', translate('terminal:displayLineNumbers')],
        ['-q', translate('terminal:reportViaExitCodeOnly')],
        ['-s', translate('terminal:suppressFileReadErrors')],
        ['-v', translate('terminal:selectNonMatchingLines')],
        ['-x', translate('terminal:requireAWholeLineMatch')],
      ],
      operands: [pattern, file],
    };
  },
  sed(): Details {
    return {
      get synopsis() {
        return translate('terminal:sedNEScriptFFileFile');
      },
      examples: ["sed -n '1,20p' app.log", "sed 's/old/new/g' input.txt"],
      options: [
        ['-n', translate('terminal:outputExplicitlyPrintedContentOnly')],
        [
          '-e',
          translate('terminal:addAnEditingScript'),
          {
            get name() {
              return translate('terminal:script');
            },
            kind: 'value',
          },
        ],
        ['-f', translate('terminal:readEditingScriptFromFile'), file],
      ],
      operands: [
        {
          get name() {
            return translate('terminal:script');
          },
          kind: 'value',
        },
        file,
      ],
    };
  },
  awk(): Details {
    return {
      get synopsis() {
        return translate('terminal:awkFSeparatorVNameValueFProgram');
      },
      examples: ["awk -F ':' '{print $1}' /etc/passwd"],
      options: [
        [
          '-F',
          translate('terminal:setFieldSeparator'),
          {
            get name() {
              return translate('terminal:separator');
            },
            kind: 'value',
          },
        ],
        [
          '-v',
          translate('terminal:setVariablesBeforeProgramExecution'),
          {
            get name() {
              return translate('terminal:nameValue');
            },
            kind: 'value',
          },
        ],
        ['-f', translate('terminal:readProgramFromFile'), file],
      ],
      operands: [
        {
          get name() {
            return translate('terminal:program');
          },
          kind: 'value',
        },
        file,
      ],
    };
  },
  sort(): Details {
    return {
      get synopsis() {
        return translate('terminal:sortOptionsOOutputFileFile');
      },
      examples: ['sort -u names.txt', 'sort -n -k 2 data.txt'],
      options: [
        ['-b', translate('terminal:ignoreLeadingFieldWhitespace')],
        ['-c', translate('terminal:checkWhetherInputIsSorted')],
        ['-d', translate('terminal:compareWhitespaceAndAlphanumericCharactersOnly')],
        ['-f', translate('terminal:ignoreCase')],
        ['-i', translate('terminal:ignoreNonPrintableCharacters')],
        ['-m', translate('terminal:mergeSortedFiles')],
        ['-n', translate('terminal:compareNumerically')],
        ['-r', translate('terminal:reverseSortOrder')],
        ['-u', translate('terminal:mergeEqualSortKeys')],
        [
          '-k',
          translate('terminal:specifySortKey'),
          {
            get name() {
              return translate('terminal:startFieldEndField');
            },
            kind: 'value',
          },
        ],
        ['-o', translate('terminal:writeToSpecifiedFile'), file],
        [
          '-t',
          translate('terminal:setFieldSeparator'),
          {
            get name() {
              return translate('terminal:separator');
            },
            kind: 'value',
          },
        ],
      ],
      operands: [file],
    };
  },
  uniq(): Details {
    return {
      get synopsis() {
        return translate('terminal:uniqCDUFFieldsSCharacters');
      },
      examples: ['sort names.txt | uniq -c'],
      options: [
        ['-c', translate('terminal:displayOccurrenceCounts')],
        ['-d', translate('terminal:outputDuplicateLinesOnly'), undefined, ['-d', '-u']],
        ['-u', translate('terminal:outputUniqueLinesOnly'), undefined, ['-d', '-u']],
        ['-f', translate('terminal:skipFieldsWhenComparing'), count],
        ['-s', translate('terminal:skipCharactersWhenComparing'), count],
      ],
      operands: [file],
    };
  },
  cut(): Details {
    return {
      get synopsis() {
        return translate('terminal:cutBListCListFListD');
      },
      examples: ["cut -d ':' -f 1 /etc/passwd"],
      options: [
        [
          '-b',
          translate('terminal:selectBytePositions'),
          {
            get name() {
              return translate('terminal:positionList');
            },
            kind: 'value',
          },
          ['-b', '-c', '-f'],
        ],
        [
          '-c',
          translate('terminal:selectCharacterPositions'),
          {
            get name() {
              return translate('terminal:positionList');
            },
            kind: 'value',
          },
          ['-b', '-c', '-f'],
        ],
        [
          '-f',
          translate('terminal:selectFields'),
          {
            get name() {
              return translate('terminal:fieldList');
            },
            kind: 'value',
          },
          ['-b', '-c', '-f'],
        ],
        [
          '-d',
          translate('terminal:setFieldSeparator'),
          {
            get name() {
              return translate('terminal:separator');
            },
            kind: 'value',
          },
        ],
        ['-s', translate('terminal:skipLinesWithoutSeparators')],
        ['-n', translate('terminal:doNotSplitMultibyteCharacters')],
      ],
      operands: [file],
    };
  },
  tr(): Details {
    return {
      get synopsis() {
        return translate('terminal:trCCDSSet1Set2');
      },
      examples: ["tr '[:lower:]' '[:upper:]'", "tr -s ' '"],
      options: [
        ['-c', translate('terminal:useByteSetComplement'), undefined, ['-c', '-C']],
        ['-C', translate('terminal:useCharacterSetComplement'), undefined, ['-c', '-C']],
        ['-d', translate('terminal:deleteMatchingCharacters')],
        ['-s', translate('terminal:squeezeRepeatedCharacters')],
      ],
      operands: [
        {
          get name() {
            return translate('terminal:characterSet');
          },
          kind: 'value',
        },
      ],
    };
  },
  wc(): Details {
    return {
      get synopsis() {
        return translate('terminal:wcCMLwFile');
      },
      examples: ['wc -l app.log'],
      options: [
        ['-c', translate('terminal:countBytes'), undefined, ['-c', '-m']],
        ['-m', translate('terminal:countCharacters'), undefined, ['-c', '-m']],
        ['-l', translate('terminal:countLines')],
        ['-w', translate('terminal:countWords')],
      ],
      operands: [file],
    };
  },
  tee(): Details {
    return {
      get synopsis() {
        return translate('terminal:teeAiFile');
      },
      examples: ['printf hello | tee output.txt'],
      options: [
        ['-a', translate('terminal:appendToFiles')],
        ['-i', translate('terminal:ignoreInterruptSignals')],
      ],
      operands: [file],
    };
  },
  printf(): Details {
    return {
      get synopsis() {
        return translate('terminal:printfFormatArgument');
      },
      examples: ['printf "%s\\n" hello'],
      operands: [
        {
          get name() {
            return translate('terminal:format');
          },
          kind: 'value',
        },
        {
          get name() {
            return translate('terminal:parameter');
          },
          kind: 'value',
        },
      ],
    };
  },
  echo(): Details {
    return {
      get synopsis() {
        return translate('terminal:echoArgument');
      },
      examples: ['echo hello'],
      operands: [
        {
          get name() {
            return translate('terminal:parameter');
          },
          kind: 'value',
        },
      ],
    };
  },
};
