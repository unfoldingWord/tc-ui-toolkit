/* eslint-env jest */
import React from 'react';
import { mount } from 'enzyme';
import { act } from 'react-dom/test-utils';
import CheckArea from '../index';

const flush = () => new Promise(resolve => setTimeout(resolve, 0));

/** mounts CheckArea in select mode with the given saved checking settings */
async function mountWithSettings(savedSettings, extraProps = {}) {
  const saveSettingsForChecking = jest.fn();
  const props = {
    mode: 'select',
    tags: [],
    comment: '',
    verseText: 'Tenemos la fe.',
    unfilteredVerseText: 'Tenemos la fe.',
    translate: key => key,
    contextId: {
      reference: {
        bookId: 'tit', chapter: 1, verse: 1,
      },
      groupId: 'faith',
      quote: 'πίστιν',
      occurrence: 1,
    },
    selections: [],
    newSelections: [],
    invalidated: false,
    targetBible: {},
    bookDetails: { id: 'tit' },
    alignedGLText: 'faith',
    handleComment: jest.fn(),
    toolsSettings: {},
    isVerseChanged: false,
    nothingToSelect: false,
    openAlertDialog: jest.fn(),
    handleEditVerse: jest.fn(),
    setToolSettings: jest.fn(),
    maximumSelections: 10,
    handleTagsCheckbox: jest.fn(),
    validateSelections: jest.fn(),
    checkIfVerseChanged: jest.fn(),
    checkIfCommentChanged: jest.fn(),
    targetLanguageDetails: { id: 'es-419', direction: 'ltr' },
    changeSelectionsInLocalState: jest.fn(),
    getSuggestions: jest.fn(() => Promise.resolve({ suggestions: [] })),
    saveSettingsForChecking,
    readSettingsForChecking: () => savedSettings,
    getModelsForChecking: jest.fn(() => Promise.resolve({ models: [], error: false })),
    ...extraProps,
  };
  let wrapper;

  await act(async () => {
    wrapper = mount(<CheckArea {...props} />);
    await flush();
  });
  wrapper.update();
  return {
    wrapper, saveSettingsForChecking, props,
  };
}

/** the checkbox in the configure AI dialog whose label is `labelKey` */
function findDialogCheckbox(wrapper, labelKey) {
  return wrapper.find('label').filterWhere(label => label.text().includes(labelKey)).find('input[type="checkbox"]');
}

async function openDialog(wrapper) {
  await act(async () => {
    wrapper.find('button').filterWhere(button => button.text() === 'suggestions.configure_ai').simulate('click');
    await flush();
  });
  wrapper.update();
}

describe('CheckArea configure AI dialog: use word alignments', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    console.log.mockRestore();
  });

  test('is on when never saved, and saving the dialog saves it unchecked', async () => {
    const { wrapper, saveSettingsForChecking } = await mountWithSettings({ suggestionsEnabled: true });
    await openDialog(wrapper);
    const checkbox = findDialogCheckbox(wrapper, 'suggestions.use_alignment_history');

    expect(checkbox).toHaveLength(1);
    expect(checkbox.prop('checked')).toBe(true);

    await act(async () => {
      checkbox.simulate('change', { target: { checked: false } });
      await flush();
    });
    wrapper.update();

    await act(async () => {
      wrapper.find('button').filterWhere(button => button.text() === 'suggestions.save').simulate('click');
      await flush();
    });

    const [saved, noRestart] = saveSettingsForChecking.mock.calls[saveSettingsForChecking.mock.calls.length - 1];
    expect(saved.llmUseAlignmentHistory).toBe(false);
    expect(noRestart).toBe(true);
  });

  test('shows the saved setting and keeps it when other settings are saved', async () => {
    const { wrapper, saveSettingsForChecking } = await mountWithSettings({
      suggestionsEnabled: true, llmUseAlignmentHistory: true, llmQueryUrl: 'http://example.test/v1',
    }, { getModelsForChecking: jest.fn(() => Promise.resolve({ models: ['some-model'], error: false })) });
    await openDialog(wrapper);
    expect(findDialogCheckbox(wrapper, 'suggestions.use_alignment_history').prop('checked')).toBe(true);

    await act(async () => {
      wrapper.find('label').filterWhere(label => label.text().includes('suggestions.use_ai')).find('input').first()
        .simulate('change', { target: { checked: true } });
      await new Promise(resolve => setTimeout(resolve, 1500)); // the checkbox change is debounced
    });

    const calls = saveSettingsForChecking.mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    expect(calls[calls.length - 1][0].llmUseAlignmentHistory).toBe(true);
  });
});

describe('CheckArea configure AI dialog: reset to defaults', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    console.log.mockRestore();
  });

  const savedSettings = {
    suggestionsEnabled: true,
    llmQueryUrl: 'http://example.test/v1',
    llmApiToken: 'secret',
    llmMaximizeRequests: true,
    llmEnableThinking: true,
    llmUseAlignmentHistory: false,
    llmTemperature: 0.9,
    llmGrouping: 5,
    algorithmCertainConfidence: 80,
    currentModel: 'some-model',
  };

  async function clickButton(wrapper, text) {
    await act(async () => {
      wrapper.find('button').filterWhere(button => button.text() === text).simulate('click');
      await flush();
    });
    wrapper.update();
  }

  test('resets the dialog fields except URL and token, and saving saves the defaults', async () => {
    const { wrapper, saveSettingsForChecking } = await mountWithSettings(savedSettings);
    await openDialog(wrapper);
    expect(findDialogCheckbox(wrapper, 'suggestions.enable_thinking').prop('checked')).toBe(true);
    expect(findDialogCheckbox(wrapper, 'suggestions.use_alignment_history').prop('checked')).toBe(false);

    await clickButton(wrapper, 'suggestions.reset_ai_defaults');

    expect(findDialogCheckbox(wrapper, 'suggestions.enable_thinking').prop('checked')).toBe(false);
    expect(findDialogCheckbox(wrapper, 'suggestions.maximize_requests').prop('checked')).toBe(false);
    expect(findDialogCheckbox(wrapper, 'suggestions.use_alignment_history').prop('checked')).toBe(true);

    await clickButton(wrapper, 'suggestions.save');

    const [saved] = saveSettingsForChecking.mock.calls[saveSettingsForChecking.mock.calls.length - 1];

    expect(saved).toMatchObject({
      llmQueryUrl: 'http://example.test/v1',
      llmApiToken: 'secret',
      llmMaximizeRequests: false,
      llmEnableThinking: false,
      llmUseAlignmentHistory: true,
      llmTemperature: 0.1,
      llmGrouping: 1,
      algorithmCertainConfidence: undefined,
      currentModel: 'local-model',
    });
  });

  test('cancel after reset keeps the saved settings', async () => {
    const { wrapper, saveSettingsForChecking } = await mountWithSettings(savedSettings);
    await openDialog(wrapper);
    await clickButton(wrapper, 'suggestions.reset_ai_defaults');
    const callsBefore = saveSettingsForChecking.mock.calls.length;
    await clickButton(wrapper, 'suggestions.cancel');

    expect(saveSettingsForChecking.mock.calls.length).toBe(callsBefore);
    await openDialog(wrapper);
    expect(findDialogCheckbox(wrapper, 'suggestions.enable_thinking').prop('checked')).toBe(true);
  });
});

describe('CheckArea "Use AI Suggestions": checks for AI models', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    console.log.mockRestore();
  });

  function findUseAiCheckbox(wrapper) {
    return wrapper.find('label').filterWhere(label => label.text().includes('suggestions.use_ai')).find('input').first();
  }

  /** turns on "Use AI Suggestions" and waits past the debounced settings save */
  async function turnOnAi(wrapper) {
    await act(async () => {
      findUseAiCheckbox(wrapper).simulate('change', { target: { checked: true } });
      await new Promise(resolve => setTimeout(resolve, 700));
    });
    wrapper.update();
  }

  const localServerStatus = (available, modelCount) => jest.fn(() => Promise.resolve({
    available, modelCount, modelSizes: {},
  }));

  test('local server without models: tells the user to check for model updates and turns it back off', async () => {
    const {
      wrapper, saveSettingsForChecking, props,
    } = await mountWithSettings({ suggestionsEnabled: true },
      { getLocalServerStatus: localServerStatus(true, 0) });
    await turnOnAi(wrapper);

    expect(props.openAlertDialog).toHaveBeenCalledWith('suggestions.no_local_ai_models');
    expect(findUseAiCheckbox(wrapper).prop('checked')).toBe(false);
    expect(saveSettingsForChecking).not.toHaveBeenCalled();
  });

  test('no local server and no AI server URL: tells the user to configure AI', async () => {
    const { wrapper, props } = await mountWithSettings({ suggestionsEnabled: true },
      { getLocalServerStatus: localServerStatus(false, 0) });
    await turnOnAi(wrapper);

    expect(props.openAlertDialog).toHaveBeenCalledWith('suggestions.no_ai_server');
    expect(findUseAiCheckbox(wrapper).prop('checked')).toBe(false);
  });

  test('AI server URL with no models (and no local server): tells the user to configure AI', async () => {
    const getModelsForChecking = jest.fn(() => Promise.resolve({ models: [], error: false }));
    const { wrapper, props } = await mountWithSettings({ suggestionsEnabled: true, llmQueryUrl: 'http://example.test/v1' },
      { getModelsForChecking });
    await turnOnAi(wrapper);

    expect(getModelsForChecking).toHaveBeenCalledWith({ baseUrl: 'http://example.test/v1', apiToken: '' });
    expect(props.openAlertDialog).toHaveBeenCalledWith('suggestions.no_ai_server');
    expect(findUseAiCheckbox(wrapper).prop('checked')).toBe(false);
  });

  test('AI server URL that fails, with a local server without models: tells the user to check for model updates', async () => {
    const getModelsForChecking = jest.fn(() => Promise.resolve({ models: null, error: 'connection refused' }));
    const { wrapper, props } = await mountWithSettings({ suggestionsEnabled: true, llmQueryUrl: 'http://example.test/v1' },
      { getModelsForChecking, getLocalServerStatus: localServerStatus(true, 0) });
    await turnOnAi(wrapper);

    expect(props.openAlertDialog).toHaveBeenCalledWith('suggestions.no_local_ai_models');
  });

  test('AI server URL with models: turns it on without a message', async () => {
    const {
      wrapper, saveSettingsForChecking, props,
    } = await mountWithSettings(
      { suggestionsEnabled: true, llmQueryUrl: 'http://example.test/v1' },
      { getModelsForChecking: jest.fn(() => Promise.resolve({ models: [{ id: 'some-model', object: 'model' }], error: false })) });
    await turnOnAi(wrapper);

    expect(props.openAlertDialog).not.toHaveBeenCalled();
    expect(findUseAiCheckbox(wrapper).prop('checked')).toBe(true);
    const [saved] = saveSettingsForChecking.mock.calls[saveSettingsForChecking.mock.calls.length - 1];
    expect(saved.llmSuggestionsEnabled).toBe(true);
  });

  test('models downloaded to the local server since mount and no AI server URL: turns it on with the local server', async () => {
    const getLocalServerStatus = jest.fn()
      .mockResolvedValueOnce({
        available: true, modelCount: 0, modelSizes: {},
      }) // on mount
      .mockResolvedValue({
        available: true, modelCount: 1, modelSizes: {},
      });
    const {
      wrapper, saveSettingsForChecking, props,
    } = await mountWithSettings({ suggestionsEnabled: true },
      { getLocalServerStatus });
    await turnOnAi(wrapper);

    expect(props.openAlertDialog).not.toHaveBeenCalled();
    expect(findUseAiCheckbox(wrapper).prop('checked')).toBe(true);
    const [saved] = saveSettingsForChecking.mock.calls[saveSettingsForChecking.mock.calls.length - 1];
    expect(saved).toMatchObject({ llmSuggestionsEnabled: true, llmUseLocalServer: true });
  });

  test('saved on, but no local server and no AI server URL: shows unchecked and asks for suggestions without AI', async () => {
    const { wrapper, props } = await mountWithSettings({ suggestionsEnabled: true, llmSuggestionsEnabled: true },
      { getLocalServerStatus: localServerStatus(false, 0) });

    expect(findUseAiCheckbox(wrapper).prop('checked')).toBe(false);
    props.getSuggestions.mock.calls.forEach(([options]) => {
      expect(options.llmSuggestionsEnabled).toBe(false);
    });
  });

  test('saved on, with the local server selected but without models: shows unchecked', async () => {
    const { wrapper } = await mountWithSettings({
      suggestionsEnabled: true, llmSuggestionsEnabled: true, llmUseLocalServer: true,
    }, { getLocalServerStatus: localServerStatus(true, 0) });

    expect(findUseAiCheckbox(wrapper).prop('checked')).toBe(false);
  });

  test('saved on, with the local server that has models: shows checked', async () => {
    const { wrapper } = await mountWithSettings({
      suggestionsEnabled: true, llmSuggestionsEnabled: true, llmUseLocalServer: true,
    }, { getLocalServerStatus: localServerStatus(true, 1) });

    expect(findUseAiCheckbox(wrapper).prop('checked')).toBe(true);
  });

  test('saved on, with an AI server URL: shows checked', async () => {
    const { wrapper } = await mountWithSettings({
      suggestionsEnabled: true, llmSuggestionsEnabled: true, llmQueryUrl: 'http://example.test/v1',
    });

    expect(findUseAiCheckbox(wrapper).prop('checked')).toBe(true);
  });

  test('saved on but not set up: turning it on checks for models', async () => {
    const { wrapper, props } = await mountWithSettings({ suggestionsEnabled: true, llmSuggestionsEnabled: true },
      { getLocalServerStatus: localServerStatus(false, 0) });
    await turnOnAi(wrapper);

    expect(props.openAlertDialog).toHaveBeenCalledWith('suggestions.no_ai_server');
    expect(findUseAiCheckbox(wrapper).prop('checked')).toBe(false);
  });

  /** clicks the button in the "download an AI model?" prompt whose text is `labelKey` */
  async function clickPromptButton(wrapper, labelKey) {
    await act(async () => {
      wrapper.find('button').filterWhere(button => button.text() === labelKey).simulate('click');
      await new Promise(resolve => setTimeout(resolve, 700));
    });
    wrapper.update();
  }

  const isPromptOpen = wrapper =>
    wrapper.find('button').filterWhere(button => button.text() === 'suggestions.download_ai_model').length > 0;

  test('local server without models and the app can download them: asks whether to download a model', async () => {
    const openDownloadModelsDialog = jest.fn();
    const { wrapper, props } = await mountWithSettings({ suggestionsEnabled: true },
      { getLocalServerStatus: localServerStatus(true, 0), openDownloadModelsDialog });
    await turnOnAi(wrapper);

    expect(isPromptOpen(wrapper)).toBe(true);
    expect(props.openAlertDialog).not.toHaveBeenCalled();
    expect(findUseAiCheckbox(wrapper).prop('checked')).toBe(false);
    expect(openDownloadModelsDialog).not.toHaveBeenCalled();
  });

  test('download prompt cancelled: does not open the download models dialog', async () => {
    const openDownloadModelsDialog = jest.fn();
    const { wrapper } = await mountWithSettings({ suggestionsEnabled: true },
      { getLocalServerStatus: localServerStatus(true, 0), openDownloadModelsDialog });
    await turnOnAi(wrapper);
    await clickPromptButton(wrapper, 'suggestions.cancel');

    expect(isPromptOpen(wrapper)).toBe(false);
    expect(openDownloadModelsDialog).not.toHaveBeenCalled();
    expect(findUseAiCheckbox(wrapper).prop('checked')).toBe(false);
  });

  test('download prompt accepted and a model downloaded: opens the dialog, then turns AI suggestions on', async () => {
    const getLocalServerStatus = jest.fn()
      .mockResolvedValueOnce({
        available: true, modelCount: 0, modelSizes: {},
      }) // on mount
      .mockResolvedValueOnce({
        available: true, modelCount: 0, modelSizes: {},
      }) // on turning AI on
      .mockResolvedValue({
        available: true, modelCount: 1, modelSizes: {},
      }); // after downloading
    const openDownloadModelsDialog = jest.fn(() => Promise.resolve());
    const { wrapper, saveSettingsForChecking } = await mountWithSettings({ suggestionsEnabled: true },
      { getLocalServerStatus, openDownloadModelsDialog });
    await turnOnAi(wrapper);
    await clickPromptButton(wrapper, 'suggestions.download_ai_model');

    expect(openDownloadModelsDialog).toHaveBeenCalledTimes(1);
    expect(isPromptOpen(wrapper)).toBe(false);
    expect(findUseAiCheckbox(wrapper).prop('checked')).toBe(true);
    const [saved] = saveSettingsForChecking.mock.calls[saveSettingsForChecking.mock.calls.length - 1];
    expect(saved).toMatchObject({ llmSuggestionsEnabled: true, llmUseLocalServer: true });
  });

  const isAiDialogOpen = wrapper => wrapper.find('button')
    .filterWhere(button => button.text() === 'suggestions.reset_ai_defaults').length > 0;

  const findModelInput = wrapper => wrapper.find('input[placeholder="suggestions.ai_model_placeholder"]');

  /** mocks of an app that gets `newModels` when its download dialog is opened */
  function downloadMocks(newModels, oldModels = []) {
    let local = oldModels;

    return {
      getLocalServerStatus: jest.fn(() => Promise.resolve({
        available: true, modelCount: local.length, modelSizes: {},
      })),
      getModelsForChecking: jest.fn(({ localServer }) => Promise.resolve(localServer ?
        { models: local.map(id => ({ id })), error: false } :
        { models: null, error: 'connection refused' })),
      openDownloadModelsDialog: jest.fn(() => {
        local = [...oldModels, ...newModels];
        return Promise.resolve();
      }),
    };
  }

  test('turning it on with models opens the configure AI dialog with a valid model', async () => {
    const { wrapper } = await mountWithSettings({ suggestionsEnabled: true, currentModel: 'gone-model' },
      downloadMocks([], ['local-a']));
    expect(isAiDialogOpen(wrapper)).toBe(false);
    await turnOnAi(wrapper);

    expect(isAiDialogOpen(wrapper)).toBe(true);
    expect(findDialogCheckbox(wrapper, 'suggestions.use_local_server').prop('checked')).toBe(true);
    expect(findModelInput(wrapper).prop('value')).toBe('local-a');
  });

  test('no AI server: opens the configure AI dialog to set one up', async () => {
    const { wrapper } = await mountWithSettings({ suggestionsEnabled: true });
    await turnOnAi(wrapper);

    expect(isAiDialogOpen(wrapper)).toBe(true);
  });

  test('restoring saved settings with AI on does not open the configure AI dialog', async () => {
    const { wrapper } = await mountWithSettings({
      suggestionsEnabled: true, llmSuggestionsEnabled: true, llmUseLocalServer: true,
    }, downloadMocks([], ['local-a']));

    expect(isAiDialogOpen(wrapper)).toBe(false);
  });

  test.each([
    ['no AI server URL', {}, []],
    ['a failing AI server URL and another local model', { llmQueryUrl: 'http://example.test/v1', llmUseLocalServer: false }, ['a-old']],
  ])('model downloaded, with %s: uses the local server and that model, and opens the dialog', async (_, settings, oldModels) => {
    const { wrapper, saveSettingsForChecking } = await mountWithSettings(
      {
        suggestionsEnabled: true, currentModel: 'remote-model', ...settings,
      }, downloadMocks(['new-model'], oldModels));
    await turnOnAi(wrapper);
    await clickPromptButton(wrapper, 'suggestions.download_ai_model');

    expect(isAiDialogOpen(wrapper)).toBe(true);
    expect(findDialogCheckbox(wrapper, 'suggestions.use_local_server').prop('checked')).toBe(true);
    expect(findModelInput(wrapper).prop('value')).toBe('new-model');
    const [saved] = saveSettingsForChecking.mock.calls[saveSettingsForChecking.mock.calls.length - 1];

    expect(saved).toMatchObject({
      llmSuggestionsEnabled: true, llmUseLocalServer: true, currentModel: 'new-model',
    });
  });

  test('saving the dialog right after turning AI on is not overwritten by the delayed save', async () => {
    const { wrapper, saveSettingsForChecking } = await mountWithSettings({ suggestionsEnabled: true },
      downloadMocks([], ['local-a']));

    await act(async () => {
      findUseAiCheckbox(wrapper).simulate('change', { target: { checked: true } });
      await new Promise(resolve => setTimeout(resolve, 50));
    });
    wrapper.update();
    await act(async () => {
      findDialogCheckbox(wrapper, 'suggestions.enable_thinking').simulate('change', { target: { checked: true } });
      await flush();
    });
    wrapper.update();
    await act(async () => {
      wrapper.find('button').filterWhere(button => button.text() === 'suggestions.save').simulate('click');
      await new Promise(resolve => setTimeout(resolve, 700));
    });

    expect(saveSettingsForChecking).toHaveBeenCalledTimes(1);
    expect(saveSettingsForChecking.mock.calls[0][1]).toBe(false); // restarts the checks, as turning AI on does
    expect(saveSettingsForChecking.mock.calls[0][0]).toMatchObject({
      llmSuggestionsEnabled: true, llmUseLocalServer: true, llmEnableThinking: true, currentModel: 'local-a',
    });
  });

  test('download prompt accepted but no model downloaded: leaves AI suggestions off without a message', async () => {
    const openDownloadModelsDialog = jest.fn(() => Promise.resolve());
    const { wrapper, props } = await mountWithSettings({ suggestionsEnabled: true },
      { getLocalServerStatus: localServerStatus(true, 0), openDownloadModelsDialog });
    await turnOnAi(wrapper);
    await clickPromptButton(wrapper, 'suggestions.download_ai_model');

    expect(openDownloadModelsDialog).toHaveBeenCalledTimes(1);
    expect(props.openAlertDialog).not.toHaveBeenCalled();
    expect(findUseAiCheckbox(wrapper).prop('checked')).toBe(false);
  });

  test('no local server, with openDownloadModelsDialog: still tells the user to configure AI', async () => {
    const openDownloadModelsDialog = jest.fn();
    const { wrapper, props } = await mountWithSettings({ suggestionsEnabled: true },
      { getLocalServerStatus: localServerStatus(false, 0), openDownloadModelsDialog });
    await turnOnAi(wrapper);

    expect(props.openAlertDialog).toHaveBeenCalledWith('suggestions.no_ai_server');
    expect(isPromptOpen(wrapper)).toBe(false);
  });

  test('turning it off does not check for models', async () => {
    const getLocalServerStatus = localServerStatus(true, 1);
    const { wrapper, props } = await mountWithSettings({
      suggestionsEnabled: true, llmSuggestionsEnabled: true, llmUseLocalServer: true,
    }, { getLocalServerStatus });
    const callsAfterMount = getLocalServerStatus.mock.calls.length;

    await act(async () => {
      findUseAiCheckbox(wrapper).simulate('change', { target: { checked: false } });
      await flush();
    });
    wrapper.update();

    expect(getLocalServerStatus.mock.calls.length).toBe(callsAfterMount);
    expect(props.openAlertDialog).not.toHaveBeenCalled();
    expect(findUseAiCheckbox(wrapper).prop('checked')).toBe(false);
  });
});
