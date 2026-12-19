terraform {
  required_version = "~> 1.13.11"
  required_providers {
    github = {
      source  = "integrations/github"
      version = "6.13.0"
    }
  }
}

provider "github" {
  owner = "shouldworknow"
}
