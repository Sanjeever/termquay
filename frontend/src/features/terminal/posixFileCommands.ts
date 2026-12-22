import { t as translate } from '../../i18n/index.ts';
import {
  type Details,
  file,
  count,
  pattern,
  directory,
  logical,
  overwrite,
} from './posixArguments';

export const fileCommands = {
  ls(): Details {
    return {
      get synopsis() {
        return translate('terminal:lsOptionsFile');
      },
      examples: ['ls -la', 'ls -lt /var/log'],
      options: [
        ['-a', translate('terminal:includeDotfiles')],
        ['-A', translate('terminal:includeHiddenEntriesExceptAnd')],
        ['-l', translate('terminal:useLongFormat')],
        ['-1', translate('terminal:oneEntryPerLine')],
        ['-C', translate('terminal:outputInColumns')],
        ['-x', translate('terminal:listMultipleColumnsAcrossRows')],
        ['-m', translate('terminal:separateWithCommas')],
        ['-R', translate('terminal:recursivelyListSubdirectories')],
        ['-d', translate('terminal:listDirectoriesThemselves')],
        ['-F', translate('terminal:appendFileTypeIndicators')],
        ['-p', translate('terminal:appendToDirectories')],
        ['-i', translate('terminal:displayInodeNumbers')],
        ['-s', translate('terminal:displayAllocatedBlocks')],
        ['-k', translate('terminal:countIn1024ByteBlocks')],
        ['-n', translate('terminal:displayNumericUsersAndGroups')],
        ['-g', translate('terminal:omitOwnerInLongFormat')],
        ['-o', translate('terminal:omitGroupInLongFormat')],
        ['-r', translate('terminal:reverseSortOrder')],
        ['-t', translate('terminal:sortByTime')],
        ['-S', translate('terminal:sortBySize')],
        ['-f', translate('terminal:outputInDirectoryOrder')],
        ['-u', translate('terminal:useAccessTime')],
        ['-c', translate('terminal:useStatusChangeTime')],
        ['-q', translate('terminal:replaceNonPrintableCharacters')],
        ['-H', translate('terminal:followSymbolicLinksOnTheCommandLine')],
        ['-L', translate('terminal:followAllSymbolicLinks')],
      ],
      operands: [file],
    };
  },
  cd(): Details {
    return {
      get synopsis() {
        return translate('terminal:cdLPDirectory');
      },
      examples: ['cd /var/log', 'cd -'],
      options: [
        ['-L', translate('terminal:useLogicalPaths'), undefined, logical],
        ['-P', translate('terminal:resolveSymbolicLinks'), undefined, logical],
      ],
      operands: [directory],
    };
  },
  pwd(): Details {
    return {
      synopsis: 'pwd [-L|-P]',
      examples: ['pwd -P'],
      options: [
        ['-L', translate('terminal:displayLogicalPath'), undefined, logical],
        ['-P', translate('terminal:displayPhysicalPath'), undefined, logical],
      ],
    };
  },
  cp(): Details {
    return {
      get synopsis() {
        return translate('terminal:cpOptionsSourceDestination');
      },
      examples: ['cp -i config.conf config.conf.bak', 'cp -R source destination'],
      options: [
        ['-f', translate('terminal:removeAnExistingDestinationThatCannotBeOpened')],
        ['-i', translate('terminal:promptBeforeOverwriting')],
        ['-p', translate('terminal:preservePermissionsOwnershipAndTimestamps')],
        ['-R', translate('terminal:copyDirectoriesRecursively')],
        ['-H', translate('terminal:followCommandLineSymbolicLinksDuringRecursion')],
        ['-L', translate('terminal:followAllSymbolicLinksDuringRecursion')],
        ['-P', translate('terminal:copyLinksThemselves')],
      ],
      operands: [file],
    };
  },
  mv(): Details {
    return {
      get synopsis() {
        return translate('terminal:mvFISourceDestination');
      },
      examples: ['mv -i old.conf new.conf'],
      options: [
        ['-f', translate('terminal:replaceDestinationDirectly'), undefined, overwrite],
        ['-i', translate('terminal:promptBeforeReplacing'), undefined, overwrite],
      ],
      operands: [file],
    };
  },
  rm(): Details {
    return {
      get synopsis() {
        return translate('terminal:rmFiRrFile');
      },
      examples: ['rm -i old.conf', 'rm -r old-directory'],
      options: [
        ['-f', translate('terminal:ignoreMissingEntriesWithoutPrompting'), undefined, overwrite],
        ['-i', translate('terminal:promptBeforeDeleting'), undefined, overwrite],
        ['-R', translate('terminal:removeDirectoriesRecursively')],
        ['-r', translate('terminal:removeDirectoriesRecursively')],
      ],
      operands: [file],
    };
  },
  mkdir(): Details {
    return {
      get synopsis() {
        return translate('terminal:mkdirPMModeDirectory');
      },
      examples: ['mkdir -p logs/archive', 'mkdir -m 700 private'],
      options: [
        ['-p', translate('terminal:createMissingParentDirectories')],
        [
          '-m',
          translate('terminal:setNewDirectoryPermissions'),
          {
            get name() {
              return translate('terminal:modeSuchAs755OrURwx');
            },
            kind: 'value',
          },
        ],
      ],
      operands: [directory],
    };
  },
  rmdir(): Details {
    return {
      get synopsis() {
        return translate('terminal:rmdirPDirectory');
      },
      examples: ['rmdir empty-directory'],
      options: [['-p', translate('terminal:alsoRemoveEmptyParentDirectories')]],
      operands: [directory],
    };
  },
  ln(): Details {
    return {
      get synopsis() {
        return translate('terminal:lnFsLPSourceDestination');
      },
      examples: ['ln -s app.conf current.conf'],
      options: [
        ['-f', translate('terminal:replaceExistingDestination')],
        ['-s', translate('terminal:createSymbolicLinks')],
        ['-L', translate('terminal:followSourceSymbolicLinksForHardLinks'), undefined, logical],
        ['-P', translate('terminal:hardLinkToTheSymbolicLinkItself'), undefined, logical],
      ],
      operands: [file],
    };
  },
  chmod(): Details {
    return {
      get synopsis() {
        return translate('terminal:chmodRModeFile');
      },
      examples: ['chmod 600 config.conf', 'chmod u+x script.sh'],
      options: [['-R', translate('terminal:changePermissionsRecursively')]],
      operands: [
        {
          get name() {
            return translate('terminal:mode');
          },
          kind: 'value',
          values: [
            ['600', translate('terminal:ownerReadWrite')],
            ['644', translate('terminal:ownerWritableReadableByAll')],
            ['700', translate('terminal:ownerAccessOnly')],
            ['755', translate('terminal:ownerWritableReadableAndExecutableByAll')],
            ['u+x', translate('terminal:addExecutePermissionForOwner')],
          ],
        },
        file,
      ],
    };
  },
  chown(): Details {
    return {
      get synopsis() {
        return translate('terminal:chownRHLPOwnerGroupFile');
      },
      examples: ['chown user:group app.conf'],
      options: [
        ['-R', translate('terminal:changeOwnershipRecursively')],
        ['-H', translate('terminal:followCommandLineDirectoryLinks')],
        ['-L', translate('terminal:followAllDirectoryLinks')],
        ['-P', translate('terminal:doNotFollowDirectoryLinks')],
      ],
      operands: [
        {
          get name() {
            return translate('terminal:ownerGroup');
          },
          kind: 'value',
        },
        file,
      ],
    };
  },
  chgrp(): Details {
    return {
      get synopsis() {
        return translate('terminal:chgrpRHLPGroupFile');
      },
      examples: ['chgrp group app.conf'],
      options: [
        ['-R', translate('terminal:changeGroupOwnershipRecursively')],
        ['-H', translate('terminal:followCommandLineDirectoryLinks')],
        ['-L', translate('terminal:followAllDirectoryLinks')],
        ['-P', translate('terminal:doNotFollowDirectoryLinks')],
      ],
      operands: [
        {
          get name() {
            return translate('terminal:group');
          },
          kind: 'value',
        },
        file,
      ],
    };
  },
  find(): Details {
    return {
      get synopsis() {
        return translate('terminal:findHLPathExpression');
      },
      examples: ["find . -type f -name '*.log'", 'find /var/log -type f -mtime +7 -print'],
      options: [
        ['-H', translate('terminal:followSymbolicLinksInCommandLinePaths')],
        ['-L', translate('terminal:followAllSymbolicLinks')],
        ['-name', translate('terminal:matchNamePattern'), pattern],
        ['-path', translate('terminal:matchPathPattern'), pattern],
        [
          '-type',
          translate('terminal:matchFileType'),
          {
            get name() {
              return translate('terminal:type');
            },
            kind: 'value',
            values: [
              ['f', translate('terminal:regularFile')],
              ['d', translate('terminal:directory')],
              ['l', translate('terminal:symbolicLink')],
              ['b', translate('terminal:blockDevice')],
              ['c', translate('terminal:characterDevice')],
              ['p', translate('terminal:namedPipe')],
              ['s', translate('terminal:socket')],
            ],
          },
        ],
        [
          '-user',
          translate('terminal:matchOwner'),
          {
            get name() {
              return translate('terminal:user');
            },
            kind: 'value',
          },
        ],
        [
          '-group',
          translate('terminal:matchGroup'),
          {
            get name() {
              return translate('terminal:group');
            },
            kind: 'value',
          },
        ],
        ['-nouser', translate('terminal:matchFilesWithNoCorrespondingUser')],
        ['-nogroup', translate('terminal:matchFilesWithNoCorrespondingGroup')],
        [
          '-perm',
          translate('terminal:matchPermissions'),
          {
            get name() {
              return translate('terminal:mode');
            },
            kind: 'value',
          },
        ],
        ['-links', translate('terminal:matchHardLinkCount'), count],
        ['-size', translate('terminal:matchSizeCSuffixMeansBytes'), count],
        ['-atime', translate('terminal:matchAccessAgeInDays'), count],
        ['-ctime', translate('terminal:matchStatusChangeAgeInDays'), count],
        ['-mtime', translate('terminal:matchModificationAgeInDays'), count],
        ['-newer', translate('terminal:matchEntriesNewerThanAReferenceFile'), file],
        ['-xdev', translate('terminal:stayOnTheSameFilesystem')],
        ['-depth', translate('terminal:processChildrenBeforeDirectories')],
        ['-prune', translate('terminal:doNotDescendIntoTheCurrentDirectory')],
        ['-print', translate('terminal:printMatchingPaths')],
        [
          '-exec',
          translate('terminal:executeACommandOnMatchesUsingAndA'),
          {
            get name() {
              return translate('terminal:command');
            },
            kind: 'value',
          },
        ],
        [
          '-ok',
          translate('terminal:executeACommandOnMatchesAfterConfirmation'),
          {
            get name() {
              return translate('terminal:command');
            },
            kind: 'value',
          },
        ],
        ['-a', translate('terminal:combineExpressionsWithLogicalAND')],
        ['-o', translate('terminal:combineExpressionsWithLogicalOR')],
      ],
      operands: [directory],
    };
  },
  du(): Details {
    return {
      get synopsis() {
        return translate('terminal:duASHLKxFile');
      },
      examples: ['du -sk /var/log'],
      options: [
        ['-a', translate('terminal:alsoListFiles'), undefined, ['-a', '-s']],
        ['-s', translate('terminal:displayTotalsForEachArgumentOnly'), undefined, ['-a', '-s']],
        ['-H', translate('terminal:followCommandLineSymbolicLinks')],
        ['-L', translate('terminal:followAllSymbolicLinks')],
        ['-k', translate('terminal:countInUnitsOf1024Bytes')],
        ['-x', translate('terminal:stayOnTheSameFilesystem')],
      ],
      operands: [file],
    };
  },
  df(): Details {
    return {
      get synopsis() {
        return translate('terminal:dfKPTFile');
      },
      examples: ['df -Pk /var'],
      options: [
        ['-k', translate('terminal:countInUnitsOf1024Bytes')],
        ['-P', translate('terminal:usePortableStandardFormat')],
        ['-t', translate('terminal:displayTotalAllocations')],
      ],
      operands: [file],
    };
  },
  touch(): Details {
    return {
      get synopsis() {
        return translate('terminal:touchAcmRReferenceTTimeFile');
      },
      examples: ['touch new.txt', 'touch -r source.txt target.txt'],
      options: [
        ['-a', translate('terminal:updateAccessTimeOnly')],
        ['-m', translate('terminal:updateModificationTimeOnly')],
        ['-c', translate('terminal:doNotCreateMissingFiles')],
        ['-r', translate('terminal:useReferenceFileTimestamps'), file, ['-r', '-t']],
        [
          '-t',
          translate('terminal:specifyTimeAsCCYYMMDDhhmmSS'),
          {
            get name() {
              return translate('terminal:time');
            },
            kind: 'value',
          },
          ['-r', '-t'],
        ],
      ],
      operands: [file],
    };
  },
  basename(): Details {
    return {
      get synopsis() {
        return translate('terminal:basenamePathSuffix');
      },
      examples: ['basename /var/log/app.log .log'],
      operands: [
        file,
        {
          get name() {
            return translate('terminal:suffix');
          },
          kind: 'value',
        },
      ],
    };
  },
  dirname(): Details {
    return {
      get synopsis() {
        return translate('terminal:dirnamePath');
      },
      examples: ['dirname /var/log/app.log'],
      operands: [file],
    };
  },
};
