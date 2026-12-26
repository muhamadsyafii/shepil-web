#define NAPI_VERSION 8
#include <node_api.h>
#include <security/pam_appl.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
  napi_async_work work;
  napi_deferred deferred;
  char *service;
  char *username;
  char *password;
  char *remote_host;
  int pam_code;
} pam_work_t;

static void secure_zero(char *buf) {
  if (!buf) return;
  volatile char *p = (volatile char *)buf;
  while (*p) {
    *p++ = 0;
  }
}

static void free_pam_work(pam_work_t *data) {
  if (!data) return;
  secure_zero(data->password);
  free(data->service);
  free(data->username);
  free(data->password);
  free(data->remote_host);
  free(data);
}

static int pam_conversation(int num_msg, const struct pam_message **msg,
                            struct pam_response **resp, void *appdata_ptr) {
  if (num_msg <= 0 || !msg || !resp) {
    return PAM_CONV_ERR;
  }

  struct pam_response *replies = calloc((size_t)num_msg, sizeof(struct pam_response));
  if (!replies) {
    return PAM_BUF_ERR;
  }

  const char *password = (const char *)appdata_ptr;

  for (int i = 0; i < num_msg; i++) {
    replies[i].resp_retcode = 0;
    replies[i].resp = NULL;

    switch (msg[i]->msg_style) {
      case PAM_PROMPT_ECHO_OFF: {
        char *copy = strdup(password ? password : "");
        if (!copy) {
          for (int j = 0; j < i; j++) {
            if (replies[j].resp) {
              secure_zero(replies[j].resp);
              free(replies[j].resp);
            }
          }
          free(replies);
          return PAM_BUF_ERR;
        }
        replies[i].resp = copy;
        break;
      }
      case PAM_PROMPT_ECHO_ON: {
        replies[i].resp = strdup("");
        if (!replies[i].resp) {
          for (int j = 0; j < i; j++) {
            if (replies[j].resp) {
              secure_zero(replies[j].resp);
              free(replies[j].resp);
            }
          }
          free(replies);
          return PAM_BUF_ERR;
        }
        break;
      }
      case PAM_ERROR_MSG:
      case PAM_TEXT_INFO:
        break;
      default:
        for (int j = 0; j < i; j++) {
          if (replies[j].resp) {
            secure_zero(replies[j].resp);
            free(replies[j].resp);
          }
        }
        free(replies);
        return PAM_CONV_ERR;
    }
  }

  *resp = replies;
  return PAM_SUCCESS;
}

static void execute_pam(napi_env env, void *raw_data) {
  (void)env;
  pam_work_t *data = (pam_work_t *)raw_data;

  struct pam_conv conv = {
    .conv = pam_conversation,
    .appdata_ptr = data->password
  };

  pam_handle_t *pamh = NULL;
  int rc = pam_start(data->service, data->username, &conv, &pamh);
  if (rc == PAM_SUCCESS) {
    if (data->remote_host && data->remote_host[0] != '\0') {
      pam_set_item(pamh, PAM_RHOST, data->remote_host);
    }
    rc = pam_authenticate(pamh, 0);
    if (rc == PAM_SUCCESS) {
      rc = pam_acct_mgmt(pamh, 0);
    }
  }

  if (pamh) {
    pam_end(pamh, rc);
  }

  secure_zero(data->password);
  data->pam_code = rc;
}

static void complete_pam(napi_env env, napi_status status, void *raw_data) {
  pam_work_t *data = (pam_work_t *)raw_data;

  if (status != napi_ok) {
    napi_value err_msg;
    napi_create_string_utf8(env, "PAM async worker failed", NAPI_AUTO_LENGTH, &err_msg);
    napi_value err;
    napi_create_error(env, NULL, err_msg, &err);
    napi_reject_deferred(env, data->deferred, err);
  } else {
    napi_value result;
    napi_create_object(env, &result);

    napi_value ok_val;
    napi_get_boolean(env, data->pam_code == PAM_SUCCESS, &ok_val);
    napi_set_named_property(env, result, "ok", ok_val);

    napi_value code_val;
    napi_create_int32(env, data->pam_code, &code_val);
    napi_set_named_property(env, result, "code", code_val);

    napi_resolve_deferred(env, data->deferred, result);
  }

  napi_delete_async_work(env, data->work);
  free_pam_work(data);
}

static char *dup_napi_string(napi_env env, napi_value val) {
  size_t len = 0;
  if (napi_get_value_string_utf8(env, val, NULL, 0, &len) != napi_ok) {
    return NULL;
  }
  char *buf = malloc(len + 1);
  if (!buf) {
    return NULL;
  }
  if (napi_get_value_string_utf8(env, val, buf, len + 1, &len) != napi_ok) {
    secure_zero(buf);
    free(buf);
    return NULL;
  }
  buf[len] = '\0';
  return buf;
}

static napi_value authenticate(napi_env env, napi_callback_info info) {
  size_t argc = 4;
  napi_value args[4];
  if (napi_get_cb_info(env, info, &argc, args, NULL, NULL) != napi_ok || argc < 3) {
    napi_throw_type_error(env, NULL, "authenticate(serviceName, username, password[, remoteHost]) required");
    return NULL;
  }

  napi_valuetype t0, t1, t2;
  napi_typeof(env, args[0], &t0);
  napi_typeof(env, args[1], &t1);
  napi_typeof(env, args[2], &t2);
  if (t0 != napi_string || t1 != napi_string || t2 != napi_string) {
    napi_throw_type_error(env, NULL, "serviceName, username, and password must be strings");
    return NULL;
  }

  pam_work_t *data = calloc(1, sizeof(pam_work_t));
  if (!data) {
    napi_throw_error(env, NULL, "Out of memory");
    return NULL;
  }

  data->service = dup_napi_string(env, args[0]);
  data->username = dup_napi_string(env, args[1]);
  data->password = dup_napi_string(env, args[2]);
  if (argc >= 4) {
    napi_valuetype t3;
    napi_typeof(env, args[3], &t3);
    if (t3 == napi_string) {
      data->remote_host = dup_napi_string(env, args[3]);
    }
  }

  if (!data->service || !data->username || !data->password) {
    free_pam_work(data);
    napi_throw_error(env, NULL, "Failed to read PAM arguments");
    return NULL;
  }

  napi_value promise;
  if (napi_create_promise(env, &data->deferred, &promise) != napi_ok) {
    free_pam_work(data);
    napi_throw_error(env, NULL, "Failed to create promise");
    return NULL;
  }

  napi_value resource_name;
  napi_create_string_utf8(env, "shepil_pam_auth", NAPI_AUTO_LENGTH, &resource_name);

  if (napi_create_async_work(env, NULL, resource_name, execute_pam, complete_pam, data, &data->work) != napi_ok) {
    napi_value err_msg;
    napi_create_string_utf8(env, "Failed to create PAM async work", NAPI_AUTO_LENGTH, &err_msg);
    napi_value err;
    napi_create_error(env, NULL, err_msg, &err);
    napi_reject_deferred(env, data->deferred, err);
    free_pam_work(data);
    return promise;
  }

  if (napi_queue_async_work(env, data->work) != napi_ok) {
    napi_delete_async_work(env, data->work);
    napi_value err_msg;
    napi_create_string_utf8(env, "Failed to queue PAM async work", NAPI_AUTO_LENGTH, &err_msg);
    napi_value err;
    napi_create_error(env, NULL, err_msg, &err);
    napi_reject_deferred(env, data->deferred, err);
    free_pam_work(data);
    return promise;
  }

  return promise;
}

static napi_value init(napi_env env, napi_value exports) {
  napi_property_descriptor desc = {
    "authenticate", NULL, authenticate, NULL, NULL, NULL, napi_default, NULL
  };
  napi_define_properties(env, exports, 1, &desc);
  return exports;
}

NAPI_MODULE(NODE_GYP_MODULE_NAME, init)

