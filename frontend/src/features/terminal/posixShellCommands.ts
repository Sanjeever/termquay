import { t as translate } from '../../i18n/index.ts';
import { type Details, file, count, directory } from './posixArguments';

export const shellCommands = {
  xargs(): Details {
    return {
      get synopsis() {
        return translate('terminal:xargsOptionsCommandArgument');
      },
      examples: ['printf "%s\\n" one two | xargs -n 1 printf "%s\\n"'],
      options: [
        [
          '-E',
          translate('terminal:setLogicalEndOfInputMarker'),
          {
            get name() {
              return translate('terminal:endMarker');
            },
            kind: 'value',
          },
        ],
        [
          '-I',
          translate('terminal:replaceTheSpecifiedPlaceholderForEachInputLine'),
          {
            get name() {
              return translate('terminal:placeholder');
            },
            kind: 'value',
          },
          ['-I', '-L', '-n'],
        ],
        ['-L', translate('terminal:nonemptyInputLinesPerInvocation'), count, ['-I', '-L', '-n']],
        ['-n', translate('terminal:argumentsPassedPerInvocation'), count, ['-I', '-L', '-n']],
        ['-p', translate('terminal:promptBeforeExecuting')],
        ['-s', translate('terminal:limitCommandLineBytes'), count],
        ['-t', translate('terminal:displayCommandsBeforeExecution')],
        ['-x', translate('terminal:stopWhenLengthLimitIsExceeded')],
      ],
      operands: [
        {
          get name() {
            return translate('terminal:commandAndArguments');
          },
          kind: 'value',
        },
      ],
    };
  },
  env(): Details {
    return {
      get synopsis() {
        return translate('terminal:envINameValueCommandArgument');
      },
      examples: ['env', 'env LC_ALL=C sort names.txt'],
      options: [['-i', translate('terminal:startWithAnEmptyEnvironment')]],
      operands: [
        {
          get name() {
            return translate('terminal:nameValueOrCommand');
          },
          kind: 'value',
        },
      ],
    };
  },
  export(): Details {
    return {
      get synopsis() {
        return translate('terminal:exportPNameValue');
      },
      examples: ['export EDITOR=vi', 'export -p'],
      options: [['-p', translate('terminal:listExportedVariables')]],
      operands: [
        {
          get name() {
            return translate('terminal:nameValue2');
          },
          kind: 'value',
        },
      ],
    };
  },
  unset(): Details {
    return {
      get synopsis() {
        return translate('terminal:unsetFVName');
      },
      examples: ['unset VARIABLE'],
      options: [
        ['-f', translate('terminal:removeFunctions'), undefined, ['-f', '-v']],
        ['-v', translate('terminal:removeVariables'), undefined, ['-f', '-v']],
      ],
      operands: [
        {
          get name() {
            return translate('terminal:name');
          },
          kind: 'value',
        },
      ],
    };
  },
  command(): Details {
    return {
      get synopsis() {
        return translate('terminal:commandPCommandArgumentCommandVVCommand');
      },
      examples: ['command -v sh'],
      options: [
        ['-p', translate('terminal:useStandardUtilitySearchPath')],
        ['-v', translate('terminal:displayCommandInterpretation')],
        ['-V', translate('terminal:displayDetailedInterpretation')],
      ],
      operands: [
        {
          get name() {
            return translate('terminal:command');
          },
          kind: 'value',
        },
      ],
    };
  },
  type(): Details {
    return {
      get synopsis() {
        return translate('terminal:typeName');
      },
      examples: ['type ls'],
      operands: [
        {
          get name() {
            return translate('terminal:commandName');
          },
          kind: 'value',
        },
      ],
    };
  },
  sleep(): Details {
    return {
      get synopsis() {
        return translate('terminal:sleepSeconds');
      },
      examples: ['sleep 5'],
      operands: [
        {
          get name() {
            return translate('terminal:seconds2');
          },
          kind: 'value',
        },
      ],
    };
  },
  uname(): Details {
    return {
      synopsis: 'uname [-amnrsv]',
      examples: ['uname -a'],
      options: [
        ['-a', translate('terminal:displayAllSystemInformation')],
        ['-m', translate('terminal:displayHardwareType')],
        ['-n', translate('terminal:displayNodeName')],
        ['-r', translate('terminal:displayOSRelease')],
        ['-s', translate('terminal:displayOSName')],
        ['-v', translate('terminal:displayOSVersion')],
      ],
    };
  },
  id(): Details {
    return {
      get synopsis() {
        return translate('terminal:idGGUNrUser');
      },
      examples: ['id', 'id -u'],
      options: [
        ['-G', translate('terminal:displayAllGroupIDs'), undefined, ['-G', '-g', '-u']],
        ['-g', translate('terminal:displayEffectiveGroupID'), undefined, ['-G', '-g', '-u']],
        ['-u', translate('terminal:displayEffectiveUserID'), undefined, ['-G', '-g', '-u']],
        ['-n', translate('terminal:useNamesInsteadOfNumbers')],
        ['-r', translate('terminal:displayRealIdentity')],
      ],
      operands: [
        {
          get name() {
            return translate('terminal:user');
          },
          kind: 'value',
        },
      ],
    };
  },
  kill(): Details {
    return {
      get synopsis() {
        return translate('terminal:killSSignalProcessKillLStatus');
      },
      examples: ['kill -s TERM 1234', 'kill -l'],
      options: [
        [
          '-s',
          translate('terminal:selectSignalToSend'),
          {
            get name() {
              return translate('terminal:signal');
            },
            kind: 'value',
            values: [
              ['TERM', translate('terminal:requestNormalTermination')],
              ['HUP', translate('terminal:hangUpOrReload')],
              ['INT', translate('terminal:interrupt')],
              ['QUIT', translate('terminal:quit')],
              ['KILL', translate('terminal:forceTermination')],
              ['STOP', translate('terminal:pause')],
              ['CONT', translate('terminal:resume')],
            ],
          },
        ],
        ['-l', translate('terminal:listOrConvertSignalNames')],
      ],
      operands: [
        {
          get name() {
            return translate('terminal:processIDOrJob');
          },
          kind: 'value',
        },
      ],
    };
  },
  nice(): Details {
    return {
      get synopsis() {
        return translate('terminal:niceNAdjustmentCommandArgument');
      },
      examples: ['nice -n 10 command'],
      options: [
        [
          '-n',
          translate('terminal:setSchedulingPriorityAdjustment'),
          {
            get name() {
              return translate('terminal:adjustment');
            },
            kind: 'value',
          },
        ],
      ],
      operands: [
        {
          get name() {
            return translate('terminal:commandAndArguments');
          },
          kind: 'value',
        },
      ],
    };
  },
  nohup(): Details {
    return {
      get synopsis() {
        return translate('terminal:nohupCommandArgument');
      },
      examples: ['nohup command > output.log 2>&1 &'],
      operands: [
        {
          get name() {
            return translate('terminal:commandAndArguments');
          },
          kind: 'value',
        },
      ],
    };
  },
  test(): Details {
    return {
      get synopsis() {
        return translate('terminal:testExpression');
      },
      examples: ['test -f config.conf', 'test -d /var/log'],
      options: [
        ['-b', translate('terminal:testForBlockDevice'), file],
        ['-c', translate('terminal:testForCharacterDevice'), file],
        ['-d', translate('terminal:testForDirectory'), directory],
        ['-e', translate('terminal:testPathExistence'), file],
        ['-f', translate('terminal:testForRegularFile'), file],
        ['-g', translate('terminal:testSetGroupIDBit'), file],
        ['-h', translate('terminal:testForSymbolicLink'), file],
        ['-L', translate('terminal:testForSymbolicLink'), file],
        [
          '-n',
          translate('terminal:testNonemptyString'),
          {
            get name() {
              return translate('terminal:string');
            },
            kind: 'value',
          },
        ],
        ['-p', translate('terminal:testForNamedPipe'), file],
        ['-r', translate('terminal:testReadability'), file],
        ['-S', translate('terminal:testForSocket'), file],
        ['-s', translate('terminal:testNonemptyFile'), file],
        [
          '-t',
          translate('terminal:testTerminalDescriptor'),
          {
            get name() {
              return translate('terminal:fileDescriptor');
            },
            kind: 'value',
          },
        ],
        ['-u', translate('terminal:testSetUserIDBit'), file],
        ['-w', translate('terminal:testWritability'), file],
        ['-x', translate('terminal:testExecutability'), file],
        [
          '-z',
          translate('terminal:testEmptyString'),
          {
            get name() {
              return translate('terminal:string');
            },
            kind: 'value',
          },
        ],
      ],
      operands: [
        {
          get name() {
            return translate('terminal:expression');
          },
          kind: 'value',
        },
      ],
    };
  },
};
