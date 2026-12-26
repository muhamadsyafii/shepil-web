{
  "targets": [
    {
      "target_name": "pam_auth",
      "sources": [
        "native/pam_auth.c"
      ],
      "conditions": [
        [
          "OS=='linux'",
          {
            "libraries": [
              "-lpam"
            ]
          }
        ]
      ]
    }
  ]
}

